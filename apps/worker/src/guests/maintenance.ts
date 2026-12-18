import { memberships, workspaces } from "@andesine/server/database";
import { toWorkspaceID } from "@andesine/contracts/primitives";
import { loadMemberDetails } from "@andesine/server/data";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { db } from "../database";

interface GuestMaintenanceDependencies {
  publish: (channel: string, message: string) => Promise<unknown>;
  removeKey: (key: string) => Promise<unknown>;
}

const INACTIVE_GUEST_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const deactivateInactiveGuests = async (
  dependencies: GuestMaintenanceDependencies
): Promise<void> => {
  const inactiveSince = new Date(Date.now() - INACTIVE_GUEST_AGE_MS);
  // A failed read rolls the batch back, so the next run retries it.
  const deactivated = await db.transaction(async (transaction) => {
    const guests = await transaction
      .update(memberships)
      .set({ deactivatedAt: new Date(), deactivatedManually: false, updatedAt: new Date() })
      .where(
        and(
          eq(memberships.kind, "guest"),
          isNull(memberships.deactivatedAt),
          lt(sql`coalesce(${memberships.lastActiveAt}, ${memberships.createdAt})`, inactiveSince),
          sql`exists (select 1 from ${workspaces} where ${workspaces.id} = ${memberships.workspaceID} and ${workspaces.deactivateInactiveGuests})`
        )
      )
      .returning({
        id: memberships.id,
        userID: memberships.userID,
        workspaceID: memberships.workspaceID
      });

    const guestsWithDetails = [];

    for (const guest of guests) {
      const member = await loadMemberDetails(transaction, {
        workspaceID: guest.workspaceID,
        membershipID: guest.id
      });

      guestsWithDetails.push({ ...guest, member: member! });
    }

    return guestsWithDetails;
  });

  for (const guest of deactivated) {
    const workspaceID = toWorkspaceID(guest.workspaceID);

    // As the backend's `getUserSessionCacheKey`; keep the two in sync.
    await dependencies.removeKey(`session:user:${guest.userID}:${guest.workspaceID}`);
    await dependencies.publish(
      `${workspaceID}:memberships`,
      JSON.stringify({ action: "membership:update", data: guest.member })
    );
  }
};

export { deactivateInactiveGuests };
