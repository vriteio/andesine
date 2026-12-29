import { memberships, roles, users, workspaces } from "@andesine/server/database";
import { assertRoleDelegation } from "#backend/lib/policy/delegation";
import type { SessionData } from "#backend/lib/policy/session";
import { toUUID, toUserID } from "@andesine/contracts/primitives";
import { db } from "#backend/lib/adapters";
import { withAuthorization } from "#backend/lib/policy";
import { and, eq, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";

interface RemoveMemberInput {
  id: string;
}

const removeMemberOperation = async (
  input: RemoveMemberInput & { workspaceID: string; auth: SessionData }
): Promise<{ userID: string }> => {
  const workspaceID = toUUID(input.workspaceID);
  const memberID = toUUID(input.id);
  const userID = await db.transaction(async (tx) => {
    await tx
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceID))
      .for("update");
    const [membership] = await tx
      .select()
      .from(memberships)
      .where(and(eq(memberships.id, memberID), eq(memberships.workspaceID, workspaceID)))
      .for("update");

    if (!membership || membership.kind === "assistant") {
      throw new ORPCError("NOT_FOUND", { message: "Membership not found" });
    }

    const [role] = await tx
      .select()
      .from(roles)
      .where(and(eq(roles.id, membership.roleID), eq(roles.workspaceID, workspaceID)));

    if (!role) throw new ORPCError("NOT_FOUND", { message: "Role not found" });

    assertRoleDelegation(input.auth, role);

    if (role.baseRole === "admin") {
      const [result] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(memberships)
        .where(and(eq(memberships.workspaceID, workspaceID), eq(memberships.roleID, role.id)));

      if (result.count <= 1) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Cannot remove the last admin from the workspace"
        });
      }
    }

    await tx
      .delete(memberships)
      .where(and(eq(memberships.id, memberID), eq(memberships.workspaceID, workspaceID)));
    const [fallback] = await tx
      .select({ workspaceID: memberships.workspaceID })
      .from(memberships)
      .where(eq(memberships.userID, membership.userID))
      .limit(1);

    await tx
      .update(users)
      .set({ currentWorkspaceID: fallback?.workspaceID ?? null, updatedAt: new Date() })
      .where(and(eq(users.id, membership.userID), eq(users.currentWorkspaceID, workspaceID)));

    return membership.userID;
  });

  return { userID: toUserID(userID) };
};
const removeMember = withAuthorization<RemoveMemberInput, undefined, { userID: string }>(
  { permissions: { session: ["memberships"], key: ["memberships"] } },
  async ({ auth, input, workspaceID }) => removeMemberOperation({ ...input, auth, workspaceID })
);

export { removeMember };
