// SPDX-License-Identifier: Elastic-2.0
import type { PoolClient } from "pg";
import type Stripe from "stripe";
import { pool } from "../database";
import { stripe } from "./client";

interface GuestSeatWorkspaceRow {
  id: string;
}
interface GuestSeatRow {
  item_id: string | null;
  seat_item_id: string | null;
  guest_seats: number;
}

// Guest seats are counted as the backend's `guestSeatCondition`; keep the two in sync.
const GUEST_SEATS_QUERY = `
  select
    w.subscription_data->>'guestSeatItemID' as item_id,
    w.subscription_data->>'seatItemID' as seat_item_id,
    (
      select count(*)::int
      from memberships m
      where m.workspace_id = w.id and m.kind = 'guest' and m.deactivated_at is null
    ) as guest_seats
  from workspaces w
  where w.id = $1
`;
// Billed counts, not current ones, so unprorated new members aren't marked paid.
const RECORD_PAID_SEATS_QUERY = `
  insert into billing_periods (workspace_id, period_start, seats, guest_seats)
  values ($1, date_trunc('month', now() at time zone 'utc')::date, $2, $3)
  on conflict (workspace_id, period_start) do update set
    seats = greatest(billing_periods.seats, excluded.seats),
    guest_seats = greatest(billing_periods.guest_seats, excluded.guest_seats)
`;

/** An item's quantity, when its billing period is this month's; until renewal it's last month's. */
const getPaidQuantity = (item: Stripe.SubscriptionItem): number => {
  const monthStart = new Date();

  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  return item.current_period_start * 1000 >= monthStart.getTime() ? (item.quantity ?? 0) : 0;
};
/** The workspace's guest seat item and its quantity, when it's above the active guests. */
const findExcessGuestSeats = async (client: Pick<PoolClient, "query">, workspaceID: string) => {
  const { rows } = await client.query<GuestSeatRow>(GUEST_SEATS_QUERY, [workspaceID]);
  const row = rows[0];

  if (!row?.item_id) return null;

  const [item, seatItem] = await Promise.all([
    stripe!.subscriptionItems.retrieve(row.item_id),
    // A stale member item only skips that count.
    row.seat_item_id ? stripe!.subscriptionItems.retrieve(row.seat_item_id).catch(() => null) : null
  ]);
  const billedQuantity = item.quantity ?? 0;

  return billedQuantity > row.guest_seats
    ? {
        itemID: row.item_id,
        billedQuantity,
        paidGuestSeats: getPaidQuantity(item),
        paidSeats: seatItem ? getPaidQuantity(seatItem) : 0,
        guestSeats: row.guest_seats
      }
    : null;
};
/** Lowers one workspace's guest seats, rechecked under the workspace lock. */
const syncWorkspaceGuestSeats = async (workspaceID: string): Promise<boolean> => {
  const unlockedExcess = await findExcessGuestSeats(pool, workspaceID);

  if (!unlockedExcess) return false;

  // Committed before taking the lock and lowering Stripe, so a failed commit keeps the paid count.
  await pool.query(RECORD_PAID_SEATS_QUERY, [
    workspaceID,
    unlockedExcess.paidSeats,
    unlockedExcess.paidGuestSeats
  ]);

  const client = await pool.connect();

  try {
    await client.query("begin");
    await client.query("select id from workspaces where id = $1 for update", [workspaceID]);

    const excess = await findExcessGuestSeats(client, workspaceID);

    if (excess) {
      await client.query(RECORD_PAID_SEATS_QUERY, [
        workspaceID,
        excess.paidSeats,
        excess.paidGuestSeats
      ]);
      // Removed seats get no credit; the lower quantity applies from the next period.
      await stripe!.subscriptionItems.update(excess.itemID, {
        quantity: excess.guestSeats,
        proration_behavior: "none"
      });
    }

    await client.query("commit");

    return Boolean(excess);
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
};
/** Lowers Stripe guest seats to active guests; runs hourly at :55, before 00:00 UTC renewals. */
const syncGuestSeats = async (): Promise<number | null> => {
  if (!stripe) return null;

  const result = await pool.query<GuestSeatWorkspaceRow>(`
    select id
    from workspaces
    where subscription_data->>'guestSeatItemID' is not null and deleting_at is null
  `);
  let lowered = 0;

  for (const { id } of result.rows) {
    try {
      if (await syncWorkspaceGuestSeats(id)) lowered += 1;
    } catch (error) {
      // A stale item (for example of an ended subscription) doesn't stop the others.
      console.error("Failed to sync guest seats", { workspaceID: id, error });
    }
  }

  return lowered;
};

export { syncGuestSeats };
