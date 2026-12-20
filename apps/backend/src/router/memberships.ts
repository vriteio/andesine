import { getUserAuthorization } from "#backend/lib/policy";
import { enforceRateLimit, RATE_LIMITS } from "#backend/lib/security";
import { emitGroupEvent, emitMembershipEvent } from "#backend/events";
import { authorized } from "#backend/lib/transport/middleware/authorized";
import { Auth } from "#backend/services/auth";
import { Billing } from "#backend/services/billing";
import { Memberships } from "#backend/services/memberships";
import { ORPCError } from "@orpc/server";
import { api } from "./implement";
import { capture, trackEvent } from "#backend/lib/analytics";
const emitUpdatedGroups = (input: {
  groups: Array<{ id: string; invitationIDs: string[]; memberIDs: string[] }>;
  memberID?: string;
  workspaceID: string;
}): void => {
  for (const group of input.groups) {
    emitGroupEvent(input.workspaceID, {
      action: "group:members-update",
      memberID: input.memberID,
      data: {
        id: group.id,
        invitationIDs: group.invitationIDs,
        memberIDs: group.memberIDs
      }
    });
  }
};
/** Invites and resends share one budget per workspace, as each can send an email. */
const limitInvitations = (workspaceID: string, headers?: Headers): Promise<void> => {
  return enforceRateLimit({
    scope: "invitations",
    key: workspaceID,
    limit: RATE_LIMITS.invitations,
    message: "Too many invitations. Try again later.",
    headers
  });
};
const handlers = api.memberships;
const authorizedHandlers = handlers.use(authorized);
const membershipsRouter = handlers.router({
  list: authorizedHandlers.list.handler(({ context, input }) => {
    return Memberships.list({ ...input, auth: context.auth });
  }),
  update: authorizedHandlers.update.handler(async ({ context, input }) => {
    const { userID, seatsChanged, member } = await Memberships.update({
      id: input.id,
      auth: context.auth,
      roleID: input.roleID,
      kind: input.kind,
      active: input.active
    });

    await Auth.invalidateSessionData({
      userID,
      workspaceID: context.auth.workspaceID
    });

    emitMembershipEvent(context.auth.workspaceID, {
      action: "membership:update",
      memberID: getUserAuthorization(context.auth)?.memberID,
      data: member
    });

    if (seatsChanged) await Billing.updateSeats({ workspaceID: context.auth.workspaceID });
  }),
  listAccess: authorizedHandlers.listAccess.handler(({ context, input }) => {
    return Memberships.listAccess({ id: input.id, auth: context.auth });
  }),
  setAccess: authorizedHandlers.setAccess.handler(async ({ context, input }) => {
    const { userID, collectionIDs } = await Memberships.setAccess({
      id: input.id,
      collections: input.collections,
      auth: context.auth
    });

    // Grants aren't in session data; each request loads them with the tree.
    for (const collectionID of collectionIDs) {
      emitGroupEvent(context.auth.workspaceID, {
        action: "restricted-assignments:update",
        affectedUserIDs: [userID],
        memberID: getUserAuthorization(context.auth)?.memberID,
        data: { collectionID }
      });
    }
  }),
  requestAccess: authorizedHandlers.requestAccess.handler(async ({ context, input }) => {
    const userID = getUserAuthorization(context.auth)?.userID;

    if (!userID) throw new ORPCError("UNAUTHORIZED");

    await enforceRateLimit({
      scope: "invitations",
      key: `guest-access:${userID}`,
      limit: RATE_LIMITS.invitations,
      message: "Too many requests. Try again later.",
      headers: context.resHeaders
    });
    await Memberships.requestAccess({ userID, workspaceID: input.workspaceID });
  }),
  getGuestPolicy: authorizedHandlers.getGuestPolicy.handler(({ context }) => {
    return Memberships.getGuestPolicy({ auth: context.auth });
  }),
  updateGuestPolicy: authorizedHandlers.updateGuestPolicy.handler(({ context, input }) => {
    return Memberships.updateGuestPolicy({ ...input, auth: context.auth });
  }),
  remove: authorizedHandlers.remove.handler(async ({ context, input }) => {
    const { userID } = await Memberships.remove({
      id: input.id,
      auth: context.auth
    });

    await Auth.invalidateSessionData({
      userID,
      workspaceID: context.auth.workspaceID
    });

    emitMembershipEvent(context.auth.workspaceID, {
      action: "membership:remove",
      memberID: getUserAuthorization(context.auth)?.memberID,
      data: {
        id: input.id
      }
    });

    await Billing.updateSeats({ workspaceID: context.auth.workspaceID });
  }),
  invite: authorizedHandlers.invite.handler(async ({ context, input }) => {
    await limitInvitations(context.auth.workspaceID, context.resHeaders);

    const newInviteDetails = await Memberships.invite({
      auth: context.auth,
      email: input.email,
      roleID: input.roleID,
      kind: input.kind,
      collections: input.collections
    });

    emitMembershipEvent(context.auth.workspaceID, {
      action: "invite:create",
      memberID: getUserAuthorization(context.auth)?.memberID,
      data: newInviteDetails.invite
    });
    trackEvent("member_invited", context.auth, {
      kind: input.kind ?? "member",
      link: input.email === undefined
    });

    return newInviteDetails;
  }),
  listInvites: authorizedHandlers.listInvites.handler(({ context, input }) => {
    return Memberships.listInvites({ ...input, auth: context.auth });
  }),
  resendInvite: authorizedHandlers.resendInvite.handler(async ({ context, input }) => {
    await limitInvitations(context.auth.workspaceID, context.resHeaders);

    const { emailDelivery } = await Memberships.resendInvite({
      id: input.id,
      auth: context.auth
    });

    return { emailDelivery };
  }),
  revokeInvite: authorizedHandlers.revokeInvite.handler(async ({ context, input }) => {
    const { updatedGroups } = await Memberships.revokeInvite({
      id: input.id,
      auth: context.auth
    });

    emitMembershipEvent(context.auth.workspaceID, {
      action: "invite:revoke",
      memberID: getUserAuthorization(context.auth)?.memberID,
      data: {
        id: input.id
      }
    });
    emitUpdatedGroups({
      groups: updatedGroups,
      memberID: getUserAuthorization(context.auth)?.memberID,
      workspaceID: context.auth.workspaceID
    });
  }),
  acceptInvite: authorizedHandlers.acceptInvite.handler(async ({ context, input }) => {
    if (!context.auth.session) {
      throw new ORPCError("FORBIDDEN", {
        message: "User must be authenticated to accept an invite"
      });
    }

    const result = await Memberships.acceptInvite({
      id: input.id,
      expires: input.expires,
      signature: input.signature,
      userID: context.auth.session.userID
    });

    await Auth.invalidateSessionData({
      userID: context.auth.session.userID,
      workspaceID: result.workspaceID
    });

    if (result.joined) {
      await Billing.updateSeats({ workspaceID: result.workspaceID });
      emitMembershipEvent(result.workspaceID, { action: "invite:revoke", data: { id: input.id } });

      // An existing guest's further invite only adds grants and groups.
      if (result.member) {
        emitMembershipEvent(result.workspaceID, {
          action: "membership:add",
          data: result.member
        });
      }

      emitUpdatedGroups({
        groups: result.updatedGroups,
        workspaceID: result.workspaceID
      });
      capture("invite_accepted", {
        userID: context.auth.session.userID,
        workspaceID: result.workspaceID,
        personPropertiesOnce: { joined_via: "invite" }
      });
    }

    return {
      workspaceID: result.workspaceID,
      workspaceName: result.workspaceName
    };
  })
});

export { membershipsRouter };
