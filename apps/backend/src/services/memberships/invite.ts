import {
  collectionInvitationRoles,
  collections,
  invitations,
  memberships,
  roles,
  users,
  workspaces
} from "@andesine/server/database";
import { type MembershipKind } from "@andesine/contracts/entities";
import { loadGuestRoleID } from "#backend/lib/guests";
import { resolveCollectionGrants, type CollectionGrant } from "#backend/lib/grants";
import {
  countMembers,
  countPendingInvites,
  FREE_MEMBER_LIMIT,
  getEffectivePlan,
  throwFreeMemberLimit
} from "#backend/lib/billing";
import { getUserAuthorization, withAuthorization } from "#backend/lib/policy";
import { assertRoleDelegation } from "#backend/lib/policy/delegation";
import type { SessionData } from "#backend/lib/policy/session";
import { toInviteID, toMembershipID, toRoleID, toUUID } from "@andesine/contracts/primitives";
import { db } from "#backend/lib/adapters";
import { deliverInvite } from "#backend/lib/messaging";
import { and, eq, inArray, lt } from "drizzle-orm";
import { ORPCError } from "@orpc/server";

interface InviteMemberInput {
  email?: string;
  roleID?: string;
  kind?: MembershipKind;
  collections?: CollectionGrant[];
  inviterID?: string;
}

const inviteMemberOperation = async (
  input: InviteMemberInput & { workspaceID: string; auth: SessionData }
) => {
  const workspaceID = toUUID(input.workspaceID);
  const kind = input.kind ?? "member";
  const normalizedEmail = input.email?.trim().toLowerCase() || null;
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const result = await db.transaction(async (tx) => {
    const [workspace] = await tx
      .select({
        name: workspaces.name,
        deletingAt: workspaces.deletingAt,
        subscriptionPlan: workspaces.subscriptionPlan
      })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceID))
      .for("update");

    if (!workspace || workspace.deletingAt) {
      throw new ORPCError("NOT_FOUND", { message: "Workspace not found" });
    }

    await tx
      .update(invitations)
      .set({ status: "expired" })
      .where(
        and(
          eq(invitations.workspaceID, workspaceID),
          eq(invitations.status, "pending"),
          lt(invitations.expiresAt, new Date())
        )
      );
    const isPro = getEffectivePlan(workspace.subscriptionPlan) === "pro";

    if (kind === "guest" && !isPro) {
      throw new ORPCError("FORBIDDEN", {
        message: "Guests are available on the Pro plan",
        data: { requiredPlan: "pro", hints: ["Upgrade to Andesine Pro to invite guests."] }
      });
    }

    const roleID =
      kind === "guest" ? await loadGuestRoleID(tx, workspaceID) : toUUID(input.roleID!);
    const grants = await resolveCollectionGrants(input.auth, tx, input.collections ?? [], kind);
    const [role] = await tx
      .select()
      .from(roles)
      .where(and(eq(roles.id, roleID), eq(roles.workspaceID, workspaceID)));

    if (!role) throw new ORPCError("BAD_REQUEST", { message: "Role not found" });
    assertRoleDelegation(input.auth, role);

    if (!isPro) {
      if (role.baseRole !== "admin") {
        throw new ORPCError("FORBIDDEN", {
          message: "On the Free plan, every member is an admin",
          data: { requiredPlan: "pro", hints: ["Invite the member with the Admin role."] }
        });
      }

      const members = await countMembers(tx, workspaceID);
      const invites = await countPendingInvites(tx, workspaceID);

      if (members + invites >= FREE_MEMBER_LIMIT) throwFreeMemberLimit();
    }

    const [existingUser] = normalizedEmail
      ? await tx.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail))
      : [];

    if (existingUser) {
      const [existingMember] = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(eq(memberships.workspaceID, workspaceID), eq(memberships.userID, existingUser.id))
        );

      if (existingMember) {
        throw new ORPCError("MEMBERSHIP_ALREADY_EXISTS", {
          status: 409,
          message: "This user is already a member of the workspace",
          data: {
            membershipID: toMembershipID(existingMember.id),
            hints: ["Use memberships.update to change the existing member role."]
          }
        });
      }
    }

    const [existingInvite] = normalizedEmail
      ? await tx
          .select({ id: invitations.id })
          .from(invitations)
          .where(
            and(
              eq(invitations.workspaceID, workspaceID),
              eq(invitations.email, normalizedEmail),
              eq(invitations.status, "pending")
            )
          )
      : [];

    if (existingInvite) {
      throw new ORPCError("INVITE_ALREADY_PENDING", {
        status: 409,
        message: "An invite has already been sent to this email",
        data: {
          inviteID: toInviteID(existingInvite.id),
          hints: ["Use memberships.resendInvite to send the pending invitation again."]
        }
      });
    }

    const [invite] = await tx
      .insert(invitations)
      .values({
        workspaceID,
        email: normalizedEmail,
        roleID,
        kind,
        invitedBy: input.inviterID ? toUUID(input.inviterID) : null,
        expiresAt
      })
      .returning();

    if (grants.length > 0) {
      await tx
        .insert(collectionInvitationRoles)
        .values(grants.map((grant) => ({ ...grant, invitationID: invite.id, workspaceID })));
    }

    // Only guest emails name their collections.
    const collectionRows =
      kind === "guest" && grants.length > 0
        ? await tx
            .select({ name: collections.name })
            .from(collections)
            .where(
              inArray(
                collections.id,
                grants.map((grant) => grant.collectionID)
              )
            )
        : [];

    return {
      invite,
      collectionNames: collectionRows.map(({ name }) => name),
      workspaceName: workspace.name
    };
  });
  const { emailDelivery, inviteLink } = await deliverInvite({
    invite: result.invite,
    workspaceName: result.workspaceName,
    collectionNames: result.collectionNames
  });

  return {
    inviteID: toInviteID(result.invite.id),
    inviteLink,
    emailDelivery,
    invite: {
      id: toInviteID(result.invite.id),
      email: result.invite.email ?? undefined,
      roleID: toRoleID(result.invite.roleID),
      kind: result.invite.kind,
      invitedBy: result.invite.invitedBy ? toMembershipID(result.invite.invitedBy) : undefined,
      status: result.invite.status,
      createdAt: result.invite.createdAt.toISOString(),
      expiresAt: result.invite.expiresAt.toISOString()
    }
  };
};
const inviteMember = withAuthorization<
  Omit<InviteMemberInput, "inviterID">,
  undefined,
  Awaited<ReturnType<typeof inviteMemberOperation>>
>(
  { permissions: { session: ["memberships"], key: ["memberships"] } },
  async ({ auth, input, workspaceID }) => {
    return inviteMemberOperation({
      ...input,
      auth,
      inviterID: getUserAuthorization(auth)?.memberID,
      workspaceID
    });
  }
);

export { inviteMember };
