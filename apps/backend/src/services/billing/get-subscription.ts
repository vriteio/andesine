import { billingPeriods, workspaces } from "@andesine/server/database";
// SPDX-License-Identifier: Elastic-2.0
import {
  countGuestSeats,
  countMembers,
  getEffectivePlan,
  getPeriodStart
} from "#backend/lib/billing";
import { config } from "#backend/lib/config";
import { toUUID } from "@andesine/contracts/primitives";
import { db } from "#backend/lib/adapters";
import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";

interface SubscriptionInfo {
  billingEnabled: boolean;
  plan: string;
  status: string;
  seats: number;
  guestSeats: number;
  paidSeats: number;
  paidGuestSeats: number;
  expiresAt: string | null;
  customerID: string | null;
  cancelAt: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  endedAt: string | null;
}

const stripeTimestampToISOString = (timestamp?: number | null): string | null => {
  return timestamp ? new Date(timestamp * 1000).toISOString() : null;
};

const getSubscription = async (input: { workspaceID: string }): Promise<SubscriptionInfo> => {
  const workspaceID = toUUID(input.workspaceID);
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceID))
    .limit(1);

  if (!workspace) throw new ORPCError("NOT_FOUND", { message: "Workspace not found" });

  const [seats, guestSeats, [period]] = await Promise.all([
    countMembers(db, workspaceID),
    countGuestSeats(db, workspaceID),
    db
      .select({ seats: billingPeriods.seats, guestSeats: billingPeriods.guestSeats })
      .from(billingPeriods)
      .where(
        and(
          eq(billingPeriods.workspaceID, workspaceID),
          eq(billingPeriods.periodStart, getPeriodStart(new Date()))
        )
      )
  ]);
  // As Stripe bills the month: at least one member seat, and no credit for removed seats.
  const paidSeats = Math.max(seats, period?.seats ?? 0, 1);
  const paidGuestSeats = Math.max(guestSeats, period?.guestSeats ?? 0);

  if (!config.BILLING_ENABLED) {
    return {
      billingEnabled: false,
      plan: "pro",
      status: "active",
      seats,
      guestSeats,
      paidSeats,
      paidGuestSeats,
      expiresAt: null,
      customerID: null,
      cancelAt: null,
      cancelAtPeriodEnd: false,
      canceledAt: null,
      endedAt: null
    };
  }

  return {
    billingEnabled: true,
    plan: getEffectivePlan(workspace.subscriptionPlan),
    status: workspace.subscriptionStatus || "active",
    seats,
    guestSeats,
    paidSeats,
    paidGuestSeats,
    expiresAt: workspace.subscriptionExpiresAt
      ? new Date(workspace.subscriptionExpiresAt).toISOString()
      : null,
    customerID: workspace.customerID || null,
    cancelAt: stripeTimestampToISOString(workspace.subscriptionData?.cancelAt),
    cancelAtPeriodEnd: workspace.subscriptionData?.cancelAtPeriodEnd || false,
    canceledAt: stripeTimestampToISOString(workspace.subscriptionData?.canceledAt),
    endedAt: stripeTimestampToISOString(workspace.subscriptionData?.endedAt)
  };
};

export { getSubscription };
export type { SubscriptionInfo };
