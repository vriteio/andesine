import {
  collectionGroupRoles,
  collectionMemberRoles,
  groups,
  isPersonMembership,
  memberships
} from "@andesine/server/database";
import {
  assertGrantsDelegation,
  assertGrantsOutsideRestricted,
  assertRemovedGrantsDelegation,
  loadGrantPermissions,
  loadGroupUserIDs,
  type CollectionGrant
} from "#backend/lib/grants";
import { toUserID, toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, inArray } from "drizzle-orm";
import type { CollectionGroupAccess, CollectionMemberAccess } from "./list-access";
import {
  assertNoActiveSchemaMigration,
  forbidAccessChange,
  loadCollectionAccessScope,
  withAuthorization
} from "#backend/lib/policy";

interface SetCollectionAccessInput {
  collectionID: string;
  groups: CollectionGroupAccess[];
  members: CollectionMemberAccess[];
}
interface AccessRow {
  id: string;
  roleID: string;
}

const setCollectionAccess = withAuthorization<
  SetCollectionAccessInput,
  undefined,
  { affectedUserIDs: string[] }
>(
  { plan: "pro", transaction: "locked-workspace", tree: true },
  async ({ auth, authorization, database, input, workspaceID }) => {
    const collectionID = toUUID(input.collectionID);
    const scope = await loadCollectionAccessScope(
      auth,
      authorization,
      database,
      input.collectionID
    );

    await assertNoActiveSchemaMigration(database, workspaceID, {
      collections: [{ action: "collection:manage-restricted-access", collectionID }]
    });

    const groupAssignments = new Map(
      input.groups.map((assignment) => [toUUID(assignment.groupID), toUUID(assignment.roleID)])
    );
    const memberAssignments = new Map(
      input.members.map((assignment) => [toUUID(assignment.memberID), toUUID(assignment.roleID)])
    );
    const groupIDs = [...groupAssignments.keys()];
    const memberIDs = [...memberAssignments.keys()];
    const [groupRows, memberRows, previousMembers, previousGroups] = await Promise.all([
      groupIDs.length > 0
        ? database
            .select({ id: groups.id })
            .from(groups)
            .where(and(eq(groups.workspaceID, workspaceID), inArray(groups.id, groupIDs)))
        : [],
      memberIDs.length > 0
        ? database
            .select({ id: memberships.id, userID: memberships.userID, kind: memberships.kind })
            .from(memberships)
            .where(
              and(
                eq(memberships.workspaceID, workspaceID),
                inArray(memberships.id, memberIDs),
                isPersonMembership
              )
            )
        : [],
      database
        .select({
          id: collectionMemberRoles.membershipID,
          roleID: collectionMemberRoles.roleID,
          userID: memberships.userID,
          kind: memberships.kind
        })
        .from(collectionMemberRoles)
        .innerJoin(memberships, eq(memberships.id, collectionMemberRoles.membershipID))
        .where(
          and(
            eq(collectionMemberRoles.workspaceID, workspaceID),
            eq(collectionMemberRoles.collectionID, collectionID)
          )
        ),
      database
        .select({ id: collectionGroupRoles.groupID, roleID: collectionGroupRoles.roleID })
        .from(collectionGroupRoles)
        .where(
          and(
            eq(collectionGroupRoles.workspaceID, workspaceID),
            eq(collectionGroupRoles.collectionID, collectionID)
          )
        )
    ]);
    const guestIDs = new Set(memberRows.filter(({ kind }) => kind === "guest").map(({ id }) => id));
    const inputMembers = [...memberAssignments].map(([id, roleID]) => ({ id, roleID }));
    const inputGuests = inputMembers.filter(({ id }) => guestIDs.has(id));
    const inputNonGuests = inputMembers.filter(({ id }) => !guestIDs.has(id));
    const inputGroups = [...groupAssignments].map(([id, roleID]) => ({ id, roleID }));
    const previousGuests = previousMembers.filter(({ kind }) => kind === "guest");
    const previousNonGuests = previousMembers.filter(({ kind }) => kind !== "guest");

    if (groupRows.length !== groupIDs.length) {
      throw new ORPCError("BAD_REQUEST", { message: "One or more groups could not be found" });
    }

    if (memberRows.length !== memberIDs.length) {
      throw new ORPCError("BAD_REQUEST", { message: "One or more members could not be found" });
    }

    if (!scope.restricted && inputNonGuests.length > 0) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Members can be granted access only to restricted collections"
      });
    }

    if (!scope.canManageRestricted && inputNonGuests.length > 0) {
      forbidAccessChange("You cannot manage restricted access to this collection");
    }

    if (!scope.canManageGroups && inputGroups.length > 0) {
      forbidAccessChange("You cannot manage group access to this collection");
    }

    if (!scope.canManageGuests && inputGuests.length > 0) {
      forbidAccessChange("You cannot manage guests");
    }

    // Each manager changes only their part; the other part stays as it is.
    const keepsMembers = !scope.canManageRestricted && scope.restricted;
    const nextGuests = scope.canManageGuests ? inputGuests : previousGuests;
    const nextNonGuests = keepsMembers ? previousNonGuests : inputNonGuests;
    const nextGroups = scope.canManageGroups ? inputGroups : previousGroups;
    const nextMembers = [...nextGuests, ...nextNonGuests];
    // Kept grants aren't checked again; standard collections check group grants as guest grants.
    const previousKeys = new Set(
      [...previousMembers, ...previousGroups].map(({ id, roleID }) => `${id}:${roleID}`)
    );
    const nextKeys = new Set(
      [...nextMembers, ...nextGroups].map(({ id, roleID }) => `${id}:${roleID}`)
    );
    const isChanged = ({ id, roleID }: AccessRow) => !previousKeys.has(`${id}:${roleID}`);
    const isRemoved = ({ id, roleID }: AccessRow) => !nextKeys.has(`${id}:${roleID}`);
    const guestCheckedGrants = [...nextGuests, ...(!scope.restricted ? nextGroups : [])].filter(
      isChanged
    );
    const restrictedGrants = [...(scope.restricted ? nextGroups : []), ...nextNonGuests].filter(
      isChanged
    );
    // Every grant is on this collection, so one check per role.
    const toRoleIDs = (rows: AccessRow[]) => [...new Set(rows.map(({ roleID }) => roleID))];
    const toCollectionGrants = (rows: AccessRow[]): CollectionGrant[] => {
      return toRoleIDs(rows).map((roleID) => ({ collectionID, roleID }));
    };

    if (guestCheckedGrants.length > 0) {
      await assertGrantsOutsideRestricted(database, workspaceID, [collectionID]);
    }

    const permissionsByRoleID = await loadGrantPermissions(
      database,
      workspaceID,
      toRoleIDs([...restrictedGrants, ...guestCheckedGrants])
    );
    const toDelegationChecks = (rows: AccessRow[], restrictedCheck: boolean) => {
      return toRoleIDs(rows).map((roleID) => ({
        collectionID,
        permissions: permissionsByRoleID.get(roleID)!,
        restrictedCheck
      }));
    };

    await assertGrantsDelegation(auth, database, [
      ...toDelegationChecks(restrictedGrants, true),
      ...toDelegationChecks(guestCheckedGrants, false)
    ]);
    await assertRemovedGrantsDelegation(
      auth,
      database,
      toCollectionGrants(previousGuests.filter(isRemoved)),
      "guest"
    );
    await assertRemovedGrantsDelegation(
      auth,
      database,
      toCollectionGrants([...previousNonGuests, ...previousGroups].filter(isRemoved)),
      "member"
    );

    await database
      .delete(collectionGroupRoles)
      .where(
        and(
          eq(collectionGroupRoles.workspaceID, workspaceID),
          eq(collectionGroupRoles.collectionID, collectionID)
        )
      );
    await database
      .delete(collectionMemberRoles)
      .where(
        and(
          eq(collectionMemberRoles.workspaceID, workspaceID),
          eq(collectionMemberRoles.collectionID, collectionID)
        )
      );

    if (nextGroups.length > 0) {
      await database
        .insert(collectionGroupRoles)
        .values(
          nextGroups.map(({ id, roleID }) => ({ collectionID, groupID: id, roleID, workspaceID }))
        );
    }

    if (nextMembers.length > 0) {
      await database.insert(collectionMemberRoles).values(
        nextMembers.map(({ id, roleID }) => ({
          collectionID,
          membershipID: id,
          roleID,
          workspaceID
        }))
      );
    }

    const changedGroupIDs = [...new Set([...nextGroups, ...previousGroups].map(({ id }) => id))];

    return {
      affectedUserIDs: [
        ...new Set([
          ...[...previousMembers, ...memberRows].map(({ userID }) => toUserID(userID)),
          ...(await loadGroupUserIDs(database, workspaceID, changedGroupIDs))
        ])
      ]
    };
  }
);

export { setCollectionAccess };
