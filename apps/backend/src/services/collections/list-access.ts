import {
  collectionGroupRoles,
  collectionMemberRoles,
  memberships
} from "@andesine/server/database";
import { toGroupID, toMembershipID, toRoleID, toUUID } from "@andesine/contracts/primitives";
import { and, eq } from "drizzle-orm";
import { loadCollectionAccessScope, withAuthorization } from "#backend/lib/policy";

interface ListCollectionAccessInput {
  collectionID: string;
}
interface CollectionGroupAccess {
  groupID: string;
  roleID: string;
}
interface CollectionMemberAccess {
  memberID: string;
  roleID: string;
}
interface CollectionAccessList {
  groups: CollectionGroupAccess[];
  members: CollectionMemberAccess[];
}

const listCollectionAccess = withAuthorization<
  ListCollectionAccessInput,
  undefined,
  CollectionAccessList
>({ plan: "pro", tree: true }, async ({ auth, authorization, database, input, workspaceID }) => {
  const collectionID = toUUID(input.collectionID);
  const scope = await loadCollectionAccessScope(auth, authorization, database, input.collectionID);
  const [groupRows, memberRows] = await Promise.all([
    scope.canManageGroups
      ? database
          .select({ groupID: collectionGroupRoles.groupID, roleID: collectionGroupRoles.roleID })
          .from(collectionGroupRoles)
          .where(
            and(
              eq(collectionGroupRoles.workspaceID, workspaceID),
              eq(collectionGroupRoles.collectionID, collectionID)
            )
          )
      : [],
    database
      .select({
        membershipID: collectionMemberRoles.membershipID,
        roleID: collectionMemberRoles.roleID,
        kind: memberships.kind
      })
      .from(collectionMemberRoles)
      .innerJoin(memberships, eq(memberships.id, collectionMemberRoles.membershipID))
      .where(
        and(
          eq(collectionMemberRoles.workspaceID, workspaceID),
          eq(collectionMemberRoles.collectionID, collectionID)
        )
      )
  ]);

  return {
    groups: groupRows.map((assignment) => ({
      groupID: toGroupID(assignment.groupID),
      roleID: toRoleID(assignment.roleID)
    })),
    members: memberRows
      .filter(({ kind }) => (kind === "guest" ? scope.canManageGuests : scope.canManageRestricted))
      .map((assignment) => ({
        memberID: toMembershipID(assignment.membershipID),
        roleID: toRoleID(assignment.roleID)
      }))
  };
});

export { listCollectionAccess };
export type { CollectionGroupAccess, CollectionMemberAccess };
