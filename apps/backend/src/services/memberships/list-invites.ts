import { collectionInvitationRoles, invitations } from "@andesine/server/database";
import { DEFAULT_PAGE_SIZE } from "@andesine/contracts/limits";
import { toPage, type Page, type PageInput } from "#backend/lib/api/pagination";
import {
  toCollectionID,
  toInviteID,
  toMembershipID,
  toRoleID,
  toUUID,
  toWorkspaceID
} from "@andesine/contracts/primitives";
import { db } from "#backend/lib/adapters";
import { type Invite } from "@andesine/contracts/entities";
import { createInviteLink } from "#backend/lib/messaging";
import { getUserAuthorization, isAdminAuthorization, withAuthorization } from "#backend/lib/policy";
import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { type CollectionGrant } from "#backend/lib/grants";

interface InviteDetails extends Invite {
  inviteLink?: string;
  workspaceID: string;
  invitedBy?: string;
  collections: CollectionGrant[];
}

const listInvitesOperation = async (
  input: PageInput & {
    workspaceID: string;
    /** Collections the caller can see; grants on others stay unnamed. */
    canAccessCollection(collectionID: string): boolean;
    /** Admins see every invite link; others only their own invites'. */
    admin: boolean;
    memberID?: string;
  }
): Promise<Page<InviteDetails>> => {
  const workspaceID = toUUID(input.workspaceID);
  const limit = input.limit ?? DEFAULT_PAGE_SIZE;
  await db
    .update(invitations)
    .set({ status: "expired" })
    .where(
      and(
        eq(invitations.workspaceID, workspaceID),
        eq(invitations.status, "pending"),
        lt(invitations.expiresAt, new Date())
      )
    );
  const rows = await db
    .select()
    .from(invitations)
    .where(
      and(
        eq(invitations.workspaceID, workspaceID),
        eq(invitations.status, "pending"),
        gt(invitations.expiresAt, new Date()),
        input.cursor ? gt(invitations.id, toUUID(input.cursor)) : undefined
      )
    )
    .orderBy(asc(invitations.id))
    .limit(limit + 1);
  const grants =
    rows.length > 0
      ? await db
          .select()
          .from(collectionInvitationRoles)
          .where(
            inArray(
              collectionInvitationRoles.invitationID,
              rows.map((invite) => invite.id)
            )
          )
      : [];

  return toPage(
    rows.map((invite) => {
      const id = toInviteID(invite.id);
      const inviteGrants = grants.filter((grant) => grant.invitationID === invite.id);
      const invitedBy = invite.invitedBy ? toMembershipID(invite.invitedBy) : undefined;
      // A link joins whoever opens it, with the invite's role, grants and groups.
      const canShareLink = input.admin || (Boolean(invitedBy) && invitedBy === input.memberID);

      return {
        id,
        email: invite.email ?? undefined,
        inviteLink: canShareLink
          ? createInviteLink({ id, expiresAt: invite.expiresAt })
          : undefined,
        workspaceID: toWorkspaceID(workspaceID),
        roleID: toRoleID(invite.roleID),
        kind: invite.kind,
        collections: inviteGrants
          .filter(({ collectionID }) => input.canAccessCollection(collectionID))
          .map((grant) => ({
            collectionID: toCollectionID(grant.collectionID),
            roleID: toRoleID(grant.roleID)
          })),
        invitedBy,
        status: invite.status,
        createdAt: invite.createdAt.toISOString(),
        expiresAt: invite.expiresAt.toISOString()
      };
    }),
    limit
  );
};
const listInvites = withAuthorization<PageInput, undefined, Page<InviteDetails>>(
  { permissions: { session: ["memberships"], key: ["memberships"] }, tree: true },
  async ({ auth, authorization, workspaceID, input }) => {
    return listInvitesOperation({
      workspaceID,
      ...input,
      canAccessCollection: (collectionID) => authorization.canAccessCollection(collectionID),
      admin: isAdminAuthorization(auth),
      memberID: getUserAuthorization(auth)?.memberID
    });
  }
);

export { listInvites };
export type { InviteDetails };
