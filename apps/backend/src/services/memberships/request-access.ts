import { memberships, roles, users, workspaces } from "@andesine/server/database";
import { toMembershipID, toUUID, toWorkspaceID } from "@andesine/contracts/primitives";
import { db, sendEmail } from "#backend/lib/adapters";
import { config } from "#backend/lib/config";
import { and, arrayContains, eq, isNotNull, isNull, or } from "drizzle-orm";
import { ORPCError } from "@orpc/server";

/** A deactivated guest asks admins for access again; one email per open request. */
const requestAccess = async (input: { userID: string; workspaceID: string }): Promise<void> => {
  const workspaceID = toUUID(input.workspaceID);
  const userID = toUUID(input.userID);
  const [guest] = await db
    .update(memberships)
    .set({ accessRequestedAt: new Date() })
    .where(
      and(
        eq(memberships.workspaceID, workspaceID),
        eq(memberships.userID, userID),
        eq(memberships.kind, "guest"),
        isNotNull(memberships.deactivatedAt),
        isNull(memberships.accessRequestedAt)
      )
    )
    .returning({ id: memberships.id });

  if (!guest) {
    const [membership] = await db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.workspaceID, workspaceID), eq(memberships.userID, userID)));

    if (!membership) throw new ORPCError("NOT_FOUND", { message: "Workspace not found" });

    return;
  }

  const [[workspace], [user], admins] = await Promise.all([
    db.select({ name: workspaces.name }).from(workspaces).where(eq(workspaces.id, workspaceID)),
    db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, userID)),
    db
      .select({ email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userID))
      .innerJoin(roles, eq(roles.id, memberships.roleID))
      .where(
        and(
          eq(memberships.workspaceID, workspaceID),
          eq(memberships.kind, "member"),
          or(eq(roles.baseRole, "admin"), arrayContains(roles.permissions, ["memberships"]))
        )
      )
  ]);
  const reviewLink = `${config.PUBLIC_APP_URL}/${toWorkspaceID(workspaceID)}/settings/guest/${toMembershipID(guest.id)}`;

  await Promise.allSettled(
    admins.map(({ email }) => {
      return sendEmail(email, "guest-access-request", {
        workspaceName: workspace?.name,
        guestName: user?.name || user?.email,
        reviewLink
      });
    })
  );
};

export { requestAccess };
