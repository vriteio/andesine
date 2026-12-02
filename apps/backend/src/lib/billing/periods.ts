// SPDX-License-Identifier: Elastic-2.0
import { billingPeriods, type DatabaseTransaction, memberships } from "@andesine/server/database";
import { db } from "#backend/lib/adapters/postgres";
import { config } from "#backend/lib/config";
import { and, eq, sql } from "drizzle-orm";
import { countMembers, memberSeatCondition } from "./members";
import { getUTCMonthPeriod, toUsageDate, type UsageCounts } from "./usage";

interface PaidSeats {
  seats: number;
  guestSeats: number;
}

/** The plan's monthly usage: Free's hard limits, or Pro's pool of the period's seats. */
const getIncludedUsage = (plan: string, seats: number): UsageCounts => {
  if (plan !== "pro") {
    return { apiCalls: config.INCLUDED_API_CALLS, aiCredits: config.INCLUDED_AI_CREDITS };
  }

  const paidSeats = Math.max(seats, 1);

  return {
    apiCalls: paidSeats * config.PRO_API_CALLS_PER_SEAT,
    aiCredits: paidSeats * config.PRO_AI_CREDITS_PER_SEAT
  };
};
const getPeriodStart = (date: Date): string => toUsageDate(getUTCMonthPeriod(date).startDate);
const seatCountSQL = (workspaceUUID: string) => {
  return sql`(select count(*)::int from ${memberships} where ${memberSeatCondition(workspaceUUID)})`;
};
/** Raises the period's seat counts to billed ones, so unprorated new seats aren't marked paid. */
const recordPeriodSeats = async (
  executor: DatabaseTransaction | typeof db,
  workspaceUUID: string,
  paid: PaidSeats,
  /** Replaces the counts instead, e.g. for a new subscription. */
  replace = false
): Promise<void> => {
  const seats = replace
    ? sql`excluded.seats`
    : sql`greatest(${billingPeriods.seats}, excluded.seats)`;
  const guestSeats = replace
    ? sql`excluded.guest_seats`
    : sql`greatest(${billingPeriods.guestSeats}, excluded.guest_seats)`;

  await executor.execute(sql`
    insert into ${billingPeriods} (workspace_id, period_start, seats, guest_seats)
    values (
      ${workspaceUUID}::uuid,
      ${getPeriodStart(new Date())}::date,
      ${paid.seats},
      ${paid.guestSeats}
    )
    on conflict (workspace_id, period_start) do update set
      seats = ${seats},
      guest_seats = ${guestSeats}
  `);
};
/** The period's highest seat count; for the current period, at least the current count. */
const getPeriodSeats = async (workspaceUUID: string, date: Date): Promise<number> => {
  const periodStart = getPeriodStart(date);
  const isCurrent = periodStart === getPeriodStart(new Date());
  const [[period], current] = await Promise.all([
    db
      .select({ seats: billingPeriods.seats })
      .from(billingPeriods)
      .where(
        and(
          eq(billingPeriods.workspaceID, workspaceUUID),
          eq(billingPeriods.periodStart, periodStart)
        )
      ),
    isCurrent ? countMembers(db, workspaceUUID) : 0
  ]);

  return Math.max(period?.seats ?? 0, current);
};

export { getIncludedUsage, getPeriodSeats, getPeriodStart, recordPeriodSeats, seatCountSQL };
