// SPDX-License-Identifier: Elastic-2.0
import { dailyUsage } from "@andesine/server/database";
import {
  getEffectivePlan,
  getIncludedUsage,
  getPeriodSeats,
  getSpendingLimit,
  getUsageCounterKey,
  getUTCMonthPeriod,
  loadUsageCounters,
  readUsageCounters,
  toUsageDate,
  type UsageCounters,
  type UsageTotals
} from "#backend/lib/billing";
import { toUUID } from "@andesine/contracts/primitives";
import { db } from "#backend/lib/adapters";
import { and, eq, gte, lte, sum } from "drizzle-orm";

const loadCounters = async (
  workspaceUUID: string,
  startDate: Date,
  endDate: Date
): Promise<UsageCounters> => {
  const [spendingLimit, seats, [row]] = await Promise.all([
    getSpendingLimit(workspaceUUID),
    getPeriodSeats(workspaceUUID, startDate),
    db
      .select({ apiCalls: sum(dailyUsage.requestCount), aiCredits: sum(dailyUsage.aiCreditCount) })
      .from(dailyUsage)
      .where(
        and(
          eq(dailyUsage.workspaceID, workspaceUUID),
          gte(dailyUsage.usageDate, toUsageDate(startDate)),
          lte(dailyUsage.usageDate, toUsageDate(endDate))
        )
      )
  ]);

  return {
    apiCalls: Number(row?.apiCalls ?? 0),
    aiCredits: Number(row?.aiCredits ?? 0),
    spendingLimit,
    seats
  };
};

const getUsageTotals = async (input: {
  workspaceID: string;
  plan: string;
}): Promise<UsageTotals> => {
  const now = new Date();
  const workspaceUUID = toUUID(input.workspaceID);
  const period = getUTCMonthPeriod(now);
  const key = getUsageCounterKey(workspaceUUID, now);

  let counters = await readUsageCounters(key);

  if (!counters) {
    const loaded = await loadCounters(workspaceUUID, period.startDate, period.endDate);

    await loadUsageCounters(key, loaded);
    counters = (await readUsageCounters(key)) ?? loaded;
  }

  const included = getIncludedUsage(getEffectivePlan(input.plan), counters.seats);

  return {
    apiCalls: { total: counters.apiCalls, limit: included.apiCalls },
    aiCredits: { total: counters.aiCredits, limit: included.aiCredits },
    spendingLimit: counters.spendingLimit,
    resetDate: period.resetDate
  };
};

export { getUsageTotals };
