import { memberships, workspaces } from "@andesine/server/database";
import { toMembershipID, toWorkspaceID } from "@andesine/contracts/primitives";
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
  const deactivated = await db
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

  for (const guest of deactivated) {
    const workspaceID = toWorkspaceID(guest.workspaceID);

    // As the backend's `getUserSessionCacheKey`; keep the two in sync.
    await dependencies.removeKey(`session:user:${guest.userID}:${guest.workspaceID}`);
    await dependencies.publish(
      `${workspaceID}:memberships`,
      JSON.stringify({ action: "membership:update", data: { id: toMembershipID(guest.id) } })
    );
  }
};

export { deactivateInactiveGuests };
