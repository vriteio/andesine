import {
  collectionMemberRoles,
  type DatabaseTransaction,
  memberships,
  roles
} from "@andesine/server/database";
import { type MembershipKind } from "@andesine/contracts/entities";
import { assertRoleDelegation } from "#backend/lib/policy/delegation";
import { loadGuestRoleID } from "#backend/lib/guests";
import { type MemberDetails } from "@andesine/contracts/memberships";
import { loadMemberDetails } from "@andesine/server/data";
import { toUUID, toUserID } from "@andesine/contracts/primitives";
import { withAuthorization } from "#backend/lib/policy";
import { and, eq, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";

interface UpdateMemberInput {
  id: string;
  roleID?: string;
  kind?: MembershipKind;
  active?: boolean;
}
interface UpdateMemberResult {
  userID: string;
  seatsChanged: boolean;
  member: MemberDetails;
}

const assertAnotherAdmin = async (tx: DatabaseTransaction, workspaceID: string): Promise<void> => {
  const [result] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(memberships)
    .innerJoin(roles, eq(roles.id, memberships.roleID))
    .where(and(eq(memberships.workspaceID, workspaceID), eq(roles.baseRole, "admin")));

  if (result.count <= 1) {
    throw new ORPCError("BAD_REQUEST", {
      message: "At least one admin is required in the workspace"
    });
  }
};
const updateMember = withAuthorization<UpdateMemberInput, undefined, UpdateMemberResult>(
  {
    permissions: { session: ["memberships"], key: ["memberships"] },
    plan: "pro",
    transaction: "locked-workspace"
  },
  async ({ auth, database: tx, input, workspaceID }) => {
    const memberID = toUUID(input.id);
    const [membership] = await tx
      .select()
      .from(memberships)
      .where(and(eq(memberships.id, memberID), eq(memberships.workspaceID, workspaceID)))
      .for("update");

    if (!membership || membership.kind === "assistant") {
      throw new ORPCError("NOT_FOUND", { message: "Membership not found" });
    }

    const [existingRole] = await tx
      .select()
      .from(roles)
      .where(and(eq(roles.id, membership.roleID), eq(roles.workspaceID, workspaceID)));
    const kind = input.kind ?? membership.kind;
    const switchesKind = kind !== membership.kind;
    const becomesGuest = switchesKind && kind === "guest";
    const becomesMember = switchesKind && kind === "member";
    const changesActivity = input.active !== undefined;
    const updates: Partial<typeof memberships.$inferInsert> = { updatedAt: new Date() };

    if (existingRole) assertRoleDelegation(auth, existingRole);

    if (kind === "guest" && input.roleID) {
      throw new ORPCError("BAD_REQUEST", { message: "Guests have no workspace role" });
    }

    if (kind === "member" && changesActivity) {
      throw new ORPCError("BAD_REQUEST", { message: "Only guests can be deactivated" });
    }

    if (becomesMember && !input.roleID) {
      throw new ORPCError("BAD_REQUEST", { message: "A role is required for members" });
    }

    if (input.roleID) {
      const [newRole] = await tx
        .select()
        .from(roles)
        .where(and(eq(roles.id, toUUID(input.roleID)), eq(roles.workspaceID, workspaceID)));

      if (!newRole) throw new ORPCError("BAD_REQUEST", { message: "Role not found" });

      assertRoleDelegation(auth, newRole);

      if (existingRole?.baseRole === "admin" && newRole.baseRole !== "admin") {
        await assertAnotherAdmin(tx, workspaceID);
      }

      updates.roleID = newRole.id;
    }

    if (becomesGuest) {
      if (existingRole?.baseRole === "admin") await assertAnotherAdmin(tx, workspaceID);

      updates.roleID = await loadGuestRoleID(tx, workspaceID);
    }

    if (switchesKind) {
      updates.kind = kind;
      updates.deactivatedAt = null;
      updates.deactivatedManually = false;
      updates.accessRequestedAt = null;
      updates.lastActiveAt = kind === "guest" ? new Date() : null;
    }

    // Guest grants don't carry over to members.
    if (becomesMember) {
      await tx
        .delete(collectionMemberRoles)
        .where(eq(collectionMemberRoles.membershipID, memberID));
    }

    if (changesActivity) {
      updates.deactivatedAt = input.active ? null : new Date();
      updates.deactivatedManually = !input.active;
      updates.accessRequestedAt = null;
      updates.lastActiveAt = input.active ? new Date() : membership.lastActiveAt;
    }

    await tx.update(memberships).set(updates).where(eq(memberships.id, memberID));

    const member = await loadMemberDetails(tx, { workspaceID, membershipID: memberID });

    return {
      userID: toUserID(membership.userID),
      seatsChanged: switchesKind || changesActivity,
      member: member!
    };
  }
);

export { updateMember };
