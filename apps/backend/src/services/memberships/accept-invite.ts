import {
  collectionInvitationRoles,
  collectionMemberRoles,
  groupInvitations,
  groupMembers,
  invitations,
  memberships,
  users,
  workspaces
} from "@andesine/server/database";
import {
  countMembers,
  FREE_MEMBER_LIMIT,
  getEffectivePlan,
  throwFreeMemberLimit
} from "#backend/lib/billing";
import {
  toMembershipID,
  toRoleID,
  toUUID,
  toUserID,
  toWorkspaceID
} from "@andesine/contracts/primitives";
import { db } from "#backend/lib/adapters";
import { verifyInviteLink } from "#backend/lib/messaging";
import { loadGroupMembersUpdates } from "#backend/lib/data";
import { and, eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";

const acceptInvite = async (input: {
  expires: number;
  id: string;
  signature: string;
  userID: string;
}) => {
  if (input.expires * 1000 <= Date.now()) {
    throw new ORPCError("INVITE_EXPIRED", {
      status: 400,
      message: "This invitation has expired",
      data: {
        hints: ["Ask a workspace member who can manage invitations to send a new invitation."]
      }
    });
  }
  if (!verifyInviteLink(input)) {
    throw new ORPCError("INVITE_INVALID", {
      status: 400,
      message: "Invalid invitation link",
      data: {
        hints: [
          "Use the complete link from the latest invitation email, or request a new invitation."
        ]
      }
    });
  }

  const invitationID = toUUID(input.id);
  const userID = toUUID(input.userID);
  const result = await db.transaction(async (tx) => {
    const [inviteWorkspace] = await tx
      .select({ workspaceID: invitations.workspaceID })
      .from(invitations)
      .where(eq(invitations.id, invitationID));

    if (!inviteWorkspace) {
      throw new ORPCError("INVITE_INVALID", {
        status: 400,
        message: "Invalid invitation link",
        data: {
          hints: [
            "Use the complete link from the latest invitation email, or request a new invitation."
          ]
        }
      });
    }

    const [workspace] = await tx
      .select({
        id: workspaces.id,
        name: workspaces.name,
        subscriptionPlan: workspaces.subscriptionPlan
      })
      .from(workspaces)
      .where(eq(workspaces.id, inviteWorkspace.workspaceID))
      .for("update");
    const [invite] = await tx
      .select()
      .from(invitations)
      .where(eq(invitations.id, invitationID))
      .for("update");
    const [user] = await tx.select().from(users).where(eq(users.id, userID));

    if (!workspace) throw new ORPCError("NOT_FOUND", { message: "Workspace not found" });
    if (!invite) {
      throw new ORPCError("INVITE_INVALID", {
        status: 400,
        message: "Invalid invitation link",
        data: {
          hints: [
            "Use the complete link from the latest invitation email, or request a new invitation."
          ]
        }
      });
    }

    if (!user) throw new ORPCError("UNAUTHORIZED", { message: "User not found" });

    const isOtherAccount =
      invite.email && user.email.trim().toLowerCase() !== invite.email.trim().toLowerCase();

    if (isOtherAccount) {
      throw new ORPCError("INVITE_ACCOUNT_MISMATCH", {
        status: 403,
        message: `This invite was sent to ${invite.email}. Sign in with that account to accept it.`
      });
    }
    if (invite.status === "accepted") {
      // Only the invited account learns the workspace; anyone can open a used link.
      throw new ORPCError("INVITE_ALREADY_ACCEPTED", {
        data: invite.email ? { workspaceID: toWorkspaceID(invite.workspaceID) } : undefined,
        status: 409,
        message: "This invitation has already been accepted"
      });
    }
    if (invite.status === "expired" || invite.expiresAt <= new Date()) {
      if (invite.status !== "expired") {
        await tx
          .update(invitations)
          .set({ status: "expired" })
          .where(eq(invitations.id, invite.id));
      }
      throw new ORPCError("INVITE_EXPIRED", {
        status: 400,
        message: "This invitation has expired",
        data: {
          hints: ["Ask a workspace member who can manage invitations to send a new invitation."]
        }
      });
    }

    const [existingMembership] = await tx
      .select()
      .from(memberships)
      .where(and(eq(memberships.userID, userID), eq(memberships.workspaceID, invite.workspaceID)));

    // Kind changes go through managers; the invite stays for them to resolve.
    if (existingMembership && existingMembership.kind !== invite.kind) {
      throw new ORPCError("CONFLICT", {
        message: `You're already a ${existingMembership.kind} of this workspace`,
        data: { hints: ["Ask a workspace manager to change your access."] }
      });
    }

    // A member opening a link keeps it unused.
    if (existingMembership && !invite.email) {
      return {
        workspace,
        membership: existingMembership,
        updatedGroups: [],
        joined: false,
        added: false
      };
    }

    const isPro = getEffectivePlan(workspace.subscriptionPlan) === "pro";

    // The workspace may have left Pro since the invite was sent.
    if (invite.kind === "guest" && !isPro) {
      throw new ORPCError("FORBIDDEN", {
        message: "Guests are available on the Pro plan",
        data: { requiredPlan: "pro", hints: ["Ask a workspace administrator to upgrade to Pro."] }
      });
    }

    // Checked again; the workspace lock keeps invites accepted at the same time in order.
    if (invite.kind === "member" && !isPro) {
      const members = await countMembers(tx, workspace.id);

      if (members >= FREE_MEMBER_LIMIT) throwFreeMemberLimit();
    }

    // The workspace lock keeps the membership found above current.
    const [membership] = existingMembership
      ? [existingMembership]
      : await tx
          .insert(memberships)
          .values({
            userID,
            workspaceID: invite.workspaceID,
            roleID: invite.roleID,
            kind: invite.kind,
            ...(invite.kind === "guest" && { lastActiveAt: new Date() })
          })
          .returning();
    const invitationGrants = await tx
      .select()
      .from(collectionInvitationRoles)
      .where(eq(collectionInvitationRoles.invitationID, invite.id));

    // An invite's grants add to an existing guest's.
    if (invitationGrants.length > 0) {
      await tx
        .insert(collectionMemberRoles)
        .values(
          invitationGrants.map((grant) => ({
            collectionID: grant.collectionID,
            membershipID: membership.id,
            roleID: grant.roleID,
            workspaceID: invite.workspaceID
          }))
        )
        .onConflictDoNothing();
    }

    const invitationGroups = await tx
      .select({ groupID: groupInvitations.groupID })
      .from(groupInvitations)
      .where(
        and(
          eq(groupInvitations.workspaceID, invite.workspaceID),
          eq(groupInvitations.invitationID, invite.id)
        )
      );

    if (invitationGroups.length > 0) {
      await tx
        .insert(groupMembers)
        .values(
          invitationGroups.map(({ groupID }) => ({
            groupID,
            membershipID: membership.id,
            workspaceID: invite.workspaceID
          }))
        )
        .onConflictDoNothing();
      await tx
        .delete(groupInvitations)
        .where(
          and(
            eq(groupInvitations.workspaceID, invite.workspaceID),
            eq(groupInvitations.invitationID, invite.id)
          )
        );
    }

    await tx.update(invitations).set({ status: "accepted" }).where(eq(invitations.id, invite.id));
    await tx
      .update(users)
      .set({ currentWorkspaceID: invite.workspaceID, updatedAt: new Date() })
      .where(eq(users.id, userID));

    const updatedGroups = await loadGroupMembersUpdates(
      tx,
      invite.workspaceID,
      invitationGroups.map(({ groupID }) => groupID)
    );

    return { workspace, membership, updatedGroups, joined: true, added: !existingMembership };
  });

  return {
    workspaceID: toWorkspaceID(result.workspace.id),
    workspaceName: result.workspace.name,
    updatedGroups: result.updatedGroups,
    joined: result.joined,
    added: result.added,
    membership: {
      id: toMembershipID(result.membership.id),
      userID: toUserID(result.membership.userID),
      roleID: toRoleID(result.membership.roleID),
      kind: result.membership.kind
    }
  };
};

export { acceptInvite };
