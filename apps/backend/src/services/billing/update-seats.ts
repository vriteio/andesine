import {
  billingPeriods,
  type DatabaseTransaction,
  type SubscriptionData,
  workspaces
} from "@andesine/server/database";
// SPDX-License-Identifier: Elastic-2.0
import {
  countGuestSeats,
  countMembers,
  dropUsageCounters,
  getPeriodStart,
  getUsageCounterKey,
  recordPeriodSeats
} from "#backend/lib/billing";
import { getErrorCode } from "#backend/lib/api/error-code";
import { config } from "#backend/lib/config";
import { toUUID } from "@andesine/contracts/primitives";
import { db, stripe } from "#backend/lib/adapters";
import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import type Stripe from "stripe";

interface GuestSeatItemSyncResult {
  guestSeatItemID?: string;
  paidGuestSeats: number;
}

/** An item's quantity, when its billing period is this month's; until renewal it's last month's. */
const getPaidQuantity = (item: Stripe.SubscriptionItem): number => {
  const renewed = item.current_period_start * 1000 >= Date.parse(getPeriodStart(new Date()));

  return renewed ? (item.quantity ?? 0) : 0;
};
/** Sets an item's quantity, prorating seats above the month's paid count; returns that count. */
const setItemQuantity = async (
  client: Stripe,
  itemID: string,
  quantity: number,
  periodQuantity: number
): Promise<number> => {
  const item = await client.subscriptionItems.retrieve(itemID);
  const billedQuantity = item.quantity ?? 0;
  const paidQuantity = Math.max(periodQuantity, getPaidQuantity(item));
  // Back to the paid count first, so only seats above it are prorated.
  const restoresPaidQuantity = quantity > paidQuantity && billedQuantity < paidQuantity;

  if (restoresPaidQuantity) {
    await client.subscriptionItems.update(itemID, {
      quantity: paidQuantity,
      proration_behavior: "none"
    });
  }

  await client.subscriptionItems.update(itemID, {
    quantity,
    proration_behavior: quantity > paidQuantity ? "create_prorations" : "none"
  });

  return paidQuantity;
};
/** Sets the guest seat item's quantity, finding or creating the item when its ID isn't stored. */
const syncGuestSeatItem = async (
  client: Stripe,
  subscriptionData: SubscriptionData,
  guestSeats: number,
  periodGuestSeats: number
): Promise<GuestSeatItemSyncResult> => {
  let paidGuestSeats = 0;
  let guestSeatItemID = subscriptionData.guestSeatItemID;

  if (guestSeatItemID) {
    // An item removed in Stripe, e.g. in the dashboard, is created again below.
    paidGuestSeats = await setItemQuantity(
      client,
      guestSeatItemID,
      guestSeats,
      periodGuestSeats
    ).catch((error: unknown) => {
      if (getErrorCode(error) !== "resource_missing") throw error;

      guestSeatItemID = undefined;

      return 0;
    });
  }

  // Also when guests were billed this month: an unstored item may need lowering to 0.
  const needsItemLookup = !guestSeatItemID && (guestSeats > 0 || periodGuestSeats > 0);

  if (needsItemLookup) {
    // The item may exist when its ID wasn't stored, for example after a failed write.
    const items = await client.subscriptionItems.list({
      subscription: subscriptionData.subscriptionID,
      limit: 100
    });
    const existingItem = items.data.find((item) => {
      return item.price.id === config.STRIPE_PRO_GUEST_SEAT_PRICE_ID;
    });

    if (existingItem) {
      paidGuestSeats = await setItemQuantity(client, existingItem.id, guestSeats, periodGuestSeats);
    }

    // Seats already paid this month aren't prorated again.
    const paidAtCreation = Math.min(guestSeats, periodGuestSeats);
    const createdItem =
      !existingItem && guestSeats > 0
        ? await client.subscriptionItems.create({
            subscription: subscriptionData.subscriptionID,
            price: config.STRIPE_PRO_GUEST_SEAT_PRICE_ID,
            quantity: paidAtCreation || guestSeats,
            proration_behavior: paidAtCreation ? "none" : "create_prorations"
          })
        : undefined;

    if (createdItem && paidAtCreation) {
      paidGuestSeats = await setItemQuantity(client, createdItem.id, guestSeats, periodGuestSeats);
    }

    guestSeatItemID = existingItem?.id ?? createdItem?.id;
  }

  return { guestSeatItemID, paidGuestSeats };
};
/** Saves billed quantities as paid, committed before the locked update. */
const recordBilledSeats = async (
  client: Stripe,
  workspaceID: string,
  replace: boolean,
  executor: DatabaseTransaction | typeof db = db
): Promise<void> => {
  const [workspace] = await executor
    .select({ subscriptionData: workspaces.subscriptionData })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceID));
  const subscriptionData = workspace?.subscriptionData;

  if (!subscriptionData?.seatItemID) return;

  const getBilledQuantity = async (itemID?: string | null): Promise<number> => {
    if (!itemID) return 0;

    return client.subscriptionItems.retrieve(itemID).then(
      (item) => getPaidQuantity(item),
      (error: unknown) => {
        // A removed item is handled, and created again, under the lock.
        if (getErrorCode(error) === "resource_missing") return 0;

        throw error;
      }
    );
  };
  const [seats, guestSeats] = await Promise.all([
    getBilledQuantity(subscriptionData.seatItemID),
    getBilledQuantity(subscriptionData.guestSeatItemID)
  ]);

  await recordPeriodSeats(executor, workspaceID, { seats, guestSeats }, replace);
};
/** Syncs Stripe seat quantities; `newSubscription` replaces a past subscription's paid counts. */
const updateSeats = async (input: {
  workspaceID: string;
  newSubscription?: boolean;
}): Promise<void> => {
  if (!config.BILLING_ENABLED) return;

  const workspaceID = toUUID(input.workspaceID);

  if (stripe) await recordBilledSeats(stripe, workspaceID, Boolean(input.newSubscription));

  await db.transaction(async (tx) => {
    const [workspace] = await tx
      .select({ subscriptionData: workspaces.subscriptionData })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceID))
      .for("update");
    const subscriptionData = workspace?.subscriptionData;
    const seatItemID = subscriptionData?.seatItemID;

    if (!subscriptionData || !seatItemID) return;
    if (!stripe) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Stripe must be configured before updating subscription seats"
      });
    }

    // Again under the lock, so a concurrent update can't restore an earlier subscription's counts.
    if (input.newSubscription) await recordBilledSeats(stripe, workspaceID, true, tx);

    const [seatCount, guestSeats, [period]] = await Promise.all([
      countMembers(tx, workspaceID),
      countGuestSeats(tx, workspaceID),
      tx
        .select({ seats: billingPeriods.seats, guestSeats: billingPeriods.guestSeats })
        .from(billingPeriods)
        .where(
          and(
            eq(billingPeriods.workspaceID, workspaceID),
            eq(billingPeriods.periodStart, getPeriodStart(new Date()))
          )
        )
    ]);

    const paidSeats = await setItemQuantity(
      stripe,
      seatItemID,
      Math.max(seatCount, 1),
      period?.seats ?? 0
    );
    const { guestSeatItemID, paidGuestSeats } = await syncGuestSeatItem(
      stripe,
      subscriptionData,
      guestSeats,
      period?.guestSeats ?? 0
    );

    if (guestSeatItemID !== subscriptionData.guestSeatItemID) {
      await tx
        .update(workspaces)
        .set({ subscriptionData: { ...subscriptionData, guestSeatItemID } })
        .where(eq(workspaces.id, workspaceID));
    }

    await recordPeriodSeats(tx, workspaceID, {
      seats: Math.max(paidSeats, seatCount, 1),
      guestSeats: Math.max(paidGuestSeats, guestSeats)
    });
  });
  // The cached pool follows the new seat count.
  await dropUsageCounters(getUsageCounterKey(workspaceID, new Date()));
};

export { updateSeats };
