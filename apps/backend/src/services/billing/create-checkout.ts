import { workspaces } from "@andesine/server/database";
// SPDX-License-Identifier: Elastic-2.0
import { toUUID, toWorkspaceID } from "@andesine/contracts/primitives";
import { db, stripe } from "#backend/lib/adapters";
import { countGuestSeats, countMembers } from "#backend/lib/billing";
import { config } from "#backend/lib/config";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

const createCheckout = async (input: {
  workspaceID: string;
  successURL: string;
  cancelURL: string;
}): Promise<{ url: string }> => {
  if (!stripe) {
    throw new ORPCError("FORBIDDEN", { message: "Billing is disabled for this installation" });
  }

  const hasPrices =
    config.STRIPE_PRO_SEAT_PRICE_ID &&
    config.STRIPE_PRO_API_CALL_PRICE_ID &&
    config.STRIPE_PRO_AI_CREDIT_PRICE_ID;

  if (!hasPrices) {
    throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Stripe price IDs not configured" });
  }

  const workspaceUUID = toUUID(input.workspaceID);
  const workspaceID = toWorkspaceID(workspaceUUID);
  const stripeClient = stripe;

  return db.transaction(async (tx) => {
    const [workspace] = await tx
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceUUID))
      .for("update");

    if (!workspace) throw new ORPCError("NOT_FOUND", { message: "Workspace not found" });
    if (workspace.deletingAt) {
      throw new ORPCError("CONFLICT", { message: "Workspace deletion is in progress" });
    }

    const seatCount = await countMembers(tx, workspaceUUID);
    // Guests kept after a cancellation, or who joined on Free, are billed again.
    const guestSeats = await countGuestSeats(tx, workspaceUUID);
    let customerID = workspace.customerID;

    if (!customerID) {
      const customer = await stripeClient.customers.create(
        {
          name: workspace.name,
          metadata: { workspaceID }
        },
        { idempotencyKey: `workspace-customer:${workspaceUUID}` }
      );

      customerID = customer.id;
      await tx
        .update(workspaces)
        .set({ customerID, updatedAt: new Date() })
        .where(eq(workspaces.id, workspaceUUID));
    }

    let hasPendingSubscription = false;
    let hasManageableSubscription = false;

    for await (const subscription of stripeClient.subscriptions.list({
      customer: customerID,
      status: "all"
    })) {
      if (subscription.status === "incomplete") {
        hasPendingSubscription = true;
      } else if (
        subscription.status !== "canceled" &&
        subscription.status !== "incomplete_expired"
      ) {
        hasManageableSubscription = true;
      }
    }

    if (hasManageableSubscription) {
      throw new ORPCError("SUBSCRIPTION_MANAGE_IN_PORTAL", {
        status: 409,
        message: "An existing subscription must be managed in Billing Portal"
      });
    }
    if (hasPendingSubscription) {
      throw new ORPCError("SUBSCRIPTION_SETUP_PENDING", {
        status: 409,
        message: "Subscription setup is still processing",
        data: { hints: ["Check the subscription status again before starting another checkout."] }
      });
    }

    const openSessions = await stripeClient.checkout.sessions.list({
      customer: customerID,
      status: "open",
      limit: 10
    });
    const existingSession = openSessions.data.find((session) => {
      return session.mode === "subscription" && session.metadata?.workspaceID === workspaceID;
    });
    // Reused only with the current seats; members or guests may have changed since.
    const seatMetadata = { seats: `${Math.max(seatCount, 1)}`, guestSeats: `${guestSeats}` };
    const hasCurrentSeats =
      existingSession?.metadata?.seats === seatMetadata.seats &&
      existingSession.metadata.guestSeats === seatMetadata.guestSeats;

    if (existingSession?.url && hasCurrentSeats) return { url: existingSession.url };
    if (existingSession) await stripeClient.checkout.sessions.expire(existingSession.id);

    const session = await stripeClient.checkout.sessions.create({
      customer: customerID,
      mode: "subscription",
      line_items: [
        {
          price: config.STRIPE_PRO_SEAT_PRICE_ID,
          quantity: Math.max(seatCount, 1)
        },
        ...(guestSeats > 0
          ? [{ price: config.STRIPE_PRO_GUEST_SEAT_PRICE_ID, quantity: guestSeats }]
          : []),
        {
          price: config.STRIPE_PRO_API_CALL_PRICE_ID
        },
        {
          price: config.STRIPE_PRO_AI_CREDIT_PRICE_ID
        }
      ],
      success_url: input.successURL,
      cancel_url: input.cancelURL,
      allow_promotion_codes: true,
      // Stripe Tax needs the address, and tax IDs the name, saved on the existing customer.
      automatic_tax: { enabled: true },
      billing_address_collection: "required",
      name_collection: { business: { enabled: true, optional: true } },
      tax_id_collection: { enabled: true },
      customer_update: { address: "auto", name: "auto" },
      metadata: { workspaceID, ...seatMetadata },
      subscription_data: {
        // Renewals on the 1st at 00:00 UTC, as the usage months; Stripe keeps short months on it.
        billing_cycle_anchor_config: { day_of_month: 1, hour: 0, minute: 0, second: 0 },
        metadata: { workspaceID },
        proration_behavior: "create_prorations"
      }
    });

    if (!session.url) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Failed to create checkout session"
      });
    }

    return { url: session.url };
  });
};

export { createCheckout };
