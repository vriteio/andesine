import {
  collectionGroupRoles,
  collectionMemberRoles,
  collections,
  roles,
  type DatabaseClient
} from "@andesine/server/database";
import { type KeyPermission, type Permission } from "@andesine/contracts/entities";
import { keyPermissionRequirements } from "@andesine/contracts/permissions";
import { and, eq, isNull } from "drizzle-orm";
import {
  type AuthorizedCollectionTree,
  loadAuthorizedCollectionTree
} from "./authorized-collection-tree";
import type { SessionData } from "./session";
import { hasAuthPermission, isAdminAuthorization } from "./permissions";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";

interface GuestGrantCheck {
  collectionID: string;
  permissions: Permission[];
}

/** A role's or key's permissions on a collection, each within the manager's own actions there. */
const assertPermissionsWithin = (
  authorization: AuthorizedCollectionTree,
  collectionID: string,
  permissions: Permission[]
): void => {
  if (permissions.includes("content")) {
    authorization.assertEntryAction(collectionID, "entry:update");
  }

  if (permissions.includes("comments")) {
    authorization.assertEntryAction(collectionID, "comment:create");
  }

  if (permissions.includes("sharing")) authorization.assertEntryAction(collectionID, "entry:share");
  if (permissions.includes("publishing")) {
    authorization.assertCollectionAction(collectionID, "collection:set-publishing");
  }
};
const assertCollectionRoleDelegation = async (
  auth: SessionData,
  permissions: Permission[],
  collectionID: string,
  database: DatabaseClient
): Promise<void> => {
  if (isAdminAuthorization(auth)) return;

  const authorization = await loadAuthorizedCollectionTree({ auth, database });

  authorization.assertCollectionAction(collectionID, "collection:manage-restricted-access");
  assertPermissionsWithin(authorization, collectionID, permissions);
};
const assertGuestAccessDelegation = async (
  auth: SessionData,
  grants: GuestGrantCheck[],
  database: DatabaseClient
): Promise<void> => {
  if (isAdminAuthorization(auth) || grants.length === 0) return;

  const authorization = await loadAuthorizedCollectionTree({ auth, database });

  for (const grant of grants) {
    authorization.assertEntryAction(grant.collectionID, "entry:read");

    if (grant.permissions.includes("content")) {
      authorization.assertEntryAction(grant.collectionID, "entry:update");
    } else if (grant.permissions.includes("comments")) {
      authorization.assertEntryAction(grant.collectionID, "comment:create");
    }
  }
};
// Without workspace-wide access, only accessible collections can be delegated, within the
// manager's role there. A selection never reaches nested boundaries, which need their own.
const assertRestrictedScopeDelegation = async (
  auth: SessionData,
  collectionIDs: string[],
  permissions: Permission[],
  database: DatabaseClient
): Promise<void> => {
  if (!collectionIDs.length || hasAuthPermission(auth, "read:restricted_collections")) return;

  // Stored selections may be in the trash; added ones are checked for existence separately.
  const authorization = await loadAuthorizedCollectionTree({
    auth,
    database,
    includeDeleted: true
  });

  for (const collectionID of collectionIDs) {
    if (!authorization.canAccessCollection(collectionID)) throw new ORPCError("NOT_FOUND");

    assertPermissionsWithin(authorization, collectionID, permissions);
  }
};
const assertRestrictedKeyDelegation = (
  auth: SessionData,
  collectionIDs: string[],
  keyPermissions: KeyPermission[],
  database: DatabaseClient
): Promise<void> => {
  const permissions = keyPermissions.flatMap((permission) => {
    return keyPermissionRequirements[permission];
  });

  return assertRestrictedScopeDelegation(auth, collectionIDs, permissions, database);
};
const assertRoleAssignmentsDelegation = async (
  auth: SessionData,
  roleID: string,
  permissions: Permission[],
  database: DatabaseClient
): Promise<void> => {
  if (isAdminAuthorization(auth)) return;

  const workspaceID = toUUID(auth.workspaceID);
  const [direct, groups] = await Promise.all([
    database
      .select({ collectionID: collectionMemberRoles.collectionID })
      .from(collectionMemberRoles)
      .innerJoin(collections, eq(collections.id, collectionMemberRoles.collectionID))
      .where(
        and(
          eq(collectionMemberRoles.workspaceID, workspaceID),
          eq(collectionMemberRoles.roleID, toUUID(roleID)),
          eq(collections.restricted, true),
          isNull(collections.deletedAt)
        )
      ),
    database
      .select({ collectionID: collectionGroupRoles.collectionID })
      .from(collectionGroupRoles)
      .innerJoin(collections, eq(collections.id, collectionGroupRoles.collectionID))
      .where(
        and(
          eq(collectionGroupRoles.workspaceID, workspaceID),
          eq(collectionGroupRoles.roleID, toUUID(roleID)),
          eq(collections.restricted, true),
          isNull(collections.deletedAt)
        )
      )
  ]);

  for (const collectionID of new Set([...direct, ...groups].map((row) => row.collectionID))) {
    await assertCollectionRoleDelegation(auth, permissions, collectionID, database);
  }
};
const assertGroupDelegation = async (
  auth: SessionData,
  groupID: string,
  database: DatabaseClient
): Promise<void> => {
  if (isAdminAuthorization(auth)) return;

  const assignments = await database
    .select({
      collectionID: collectionGroupRoles.collectionID,
      permissions: roles.permissions,
      restricted: collections.restricted
    })
    .from(collectionGroupRoles)
    .innerJoin(roles, eq(roles.id, collectionGroupRoles.roleID))
    .innerJoin(collections, eq(collections.id, collectionGroupRoles.collectionID))
    .where(
      and(
        eq(collectionGroupRoles.workspaceID, toUUID(auth.workspaceID)),
        eq(collectionGroupRoles.groupID, toUUID(groupID)),
        isNull(collections.deletedAt)
      )
    );

  for (const assignment of assignments.filter(({ restricted }) => restricted)) {
    await assertCollectionRoleDelegation(
      auth,
      assignment.permissions,
      assignment.collectionID,
      database
    );
  }

  // Grants on standard collections reach only the group's guests.
  await assertGuestAccessDelegation(
    auth,
    assignments.filter(({ restricted }) => !restricted),
    database
  );
};

export {
  assertCollectionRoleDelegation,
  assertGuestAccessDelegation,
  assertRestrictedKeyDelegation,
  assertRestrictedScopeDelegation,
  assertRoleAssignmentsDelegation,
  assertGroupDelegation
};
