import {
  collectionGroupRoles,
  collectionInvitationRoles,
  collectionMemberRoles,
  collections,
  groupMembers,
  groups,
  memberships,
  roles,
  type DatabaseClient
} from "@andesine/server/database";
import { type Permission } from "@andesine/contracts/entities";
import { toCollectionID, toRoleID, toUserID, toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  assertCollectionRoleDelegation,
  assertGuestAccessDelegation
} from "#backend/lib/policy/delegation-collections";
import {
  assertNoActiveSchemaMigration,
  type AuthorizedCollectionTree,
  type SessionData
} from "#backend/lib/policy";

interface CollectionGrant {
  collectionID: string;
  roleID: string;
}
interface GrantDelegationCheck {
  collectionID: string;
  permissions: Permission[];
  restrictedCheck: boolean;
}
/** A membership or group, by UUID. */
interface GrantPrincipal {
  kind: "member" | "group";
  id: string;
}
interface SetPrincipalGrantsInput {
  auth: SessionData;
  authorization: AuthorizedCollectionTree;
  database: DatabaseClient;
  principal: GrantPrincipal;
  grants: CollectionGrant[];
  target: GrantTarget;
}

/** Members: restricted collections only; groups' standard-collection grants reach only guests. */
type GrantTarget = "guest" | "member" | "group";

/** Grants (collection UUIDs) inside a restricted collection must be on that one itself. */
const assertGrantsOutsideRestricted = async (
  database: DatabaseClient,
  workspaceID: string,
  collectionIDs: string[]
): Promise<void> => {
  if (collectionIDs.length === 0) return;

  const result = await database.execute<{ inside: boolean }>(sql`
    with recursive lineage as (
      select parent_id
      from ${collections}
      where workspace_id = ${workspaceID}::uuid
        and id in (${sql.join(
          collectionIDs.map((collectionID) => sql`${collectionID}::uuid`),
          sql`, `
        )})
        and restricted = false
      union
      select parent.parent_id
      from ${collections} parent
      inner join lineage on parent.id = lineage.parent_id
      where parent.workspace_id = ${workspaceID}::uuid and parent.restricted = false
    )
    select exists (
      select 1
      from lineage
      inner join ${collections} parent on parent.id = lineage.parent_id
      where parent.workspace_id = ${workspaceID}::uuid and parent.restricted
    ) as inside
  `);

  if (!result.rows[0]?.inside) return;

  throw new ORPCError("BAD_REQUEST", {
    message: "A restricted collection can be granted, but not the collections inside it"
  });
};
/** The roles' (UUIDs) permissions; the Admin role can't be granted to collections. */
const loadGrantPermissions = async (
  database: DatabaseClient,
  workspaceID: string,
  roleIDs: string[]
): Promise<Map<string, Permission[]>> => {
  if (roleIDs.length === 0) return new Map();

  const roleRows = await database
    .select({ id: roles.id, baseRole: roles.baseRole, permissions: roles.permissions })
    .from(roles)
    .where(and(eq(roles.workspaceID, workspaceID), inArray(roles.id, roleIDs)));

  if (roleRows.length !== roleIDs.length) {
    throw new ORPCError("BAD_REQUEST", { message: "One or more roles could not be found" });
  }

  if (roleRows.some((role) => role.baseRole === "admin")) {
    throw new ORPCError("BAD_REQUEST", {
      message: "The Admin role cannot be granted to collections"
    });
  }

  return new Map(roleRows.map((role) => [role.id, role.permissions]));
};
/** Grants a manager adds or removes need their delegation; restricted ones per collection. */
const assertGrantsDelegation = async (
  auth: SessionData,
  database: DatabaseClient,
  grants: GrantDelegationCheck[]
): Promise<void> => {
  for (const grant of grants.filter(({ restrictedCheck }) => restrictedCheck)) {
    await assertCollectionRoleDelegation(auth, grant.permissions, grant.collectionID, database);
  }

  await assertGuestAccessDelegation(
    auth,
    grants.filter(({ restrictedCheck }) => !restrictedCheck),
    database
  );
};
const assertRemovedGrantsDelegation = async (
  auth: SessionData,
  database: DatabaseClient,
  removed: CollectionGrant[],
  target: GrantTarget
): Promise<void> => {
  if (removed.length === 0) return;

  const [roleRows, restrictedRows] = await Promise.all([
    database
      .select({ id: roles.id, permissions: roles.permissions })
      .from(roles)
      .where(inArray(roles.id, [...new Set(removed.map(({ roleID }) => roleID))])),
    database
      .select({ id: collections.id })
      .from(collections)
      .where(
        and(
          inArray(
            collections.id,
            removed.map(({ collectionID }) => collectionID)
          ),
          eq(collections.restricted, true)
        )
      )
  ]);
  const permissionsByRoleID = new Map(roleRows.map((role) => [role.id, role.permissions]));
  const restrictedIDs = new Set(restrictedRows.map(({ id }) => id));

  await assertGrantsDelegation(
    auth,
    database,
    removed.map(({ collectionID, roleID }) => ({
      collectionID,
      permissions: permissionsByRoleID.get(roleID) ?? [],
      restrictedCheck: target !== "guest" && restrictedIDs.has(collectionID)
    }))
  );
};
/** Checks collection grants for a guest, member or group, and returns them with UUIDs. */
const resolveCollectionGrants = async (
  auth: SessionData,
  database: DatabaseClient,
  grants: CollectionGrant[],
  target: GrantTarget,
  /** Kept grants (UUIDs) aren't checked again, so others' grants don't block a manager. */
  previous: CollectionGrant[] = []
): Promise<CollectionGrant[]> => {
  const workspaceID = toUUID(auth.workspaceID);
  const keptKeys = new Set(previous.map(({ collectionID, roleID }) => `${collectionID}:${roleID}`));
  const roleIDsByCollectionID = new Map(
    grants.map((grant) => [toUUID(grant.collectionID), toUUID(grant.roleID)])
  );
  const collectionIDs = [...roleIDsByCollectionID.keys()];
  const roleIDs = [...new Set(roleIDsByCollectionID.values())];

  if (collectionIDs.length !== grants.length) {
    throw new ORPCError("BAD_REQUEST", { message: "Each collection can be granted only once" });
  }

  if (collectionIDs.length === 0) return [];

  const [permissionsByRoleID, collectionRows] = await Promise.all([
    loadGrantPermissions(database, workspaceID, roleIDs),
    database
      .select({ id: collections.id, restricted: collections.restricted })
      .from(collections)
      .where(
        and(
          eq(collections.workspaceID, workspaceID),
          inArray(collections.id, collectionIDs),
          isNull(collections.deletedAt)
        )
      )
  ]);
  const restrictedIDs = new Set(collectionRows.filter((row) => row.restricted).map(({ id }) => id));
  const resolved = [...roleIDsByCollectionID].map(([collectionID, roleID]) => ({
    collectionID,
    roleID,
    permissions: permissionsByRoleID.get(roleID)!,
    restrictedCheck: target !== "guest" && restrictedIDs.has(collectionID)
  }));

  if (collectionRows.length !== collectionIDs.length) {
    throw new ORPCError("BAD_REQUEST", { message: "One or more collections could not be found" });
  }

  if (target === "member" && restrictedIDs.size !== collectionIDs.length) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Members can be granted access only to restricted collections"
    });
  }

  const changed = resolved.filter(({ collectionID, roleID }) => {
    return !keptKeys.has(`${collectionID}:${roleID}`);
  });

  // Only new ones: a kept grant whose parent was restricted later has no effect, and still saves.
  await assertGrantsOutsideRestricted(
    database,
    workspaceID,
    changed.map(({ collectionID }) => collectionID)
  );
  await assertGrantsDelegation(auth, database, changed);

  return resolved.map(({ collectionID, roleID }) => ({ collectionID, roleID }));
};
/** A member's or group's grants, by UUID. */
const loadGrants = (database: DatabaseClient, principal: GrantPrincipal) => {
  return principal.kind === "member"
    ? database
        .select({
          collectionID: collectionMemberRoles.collectionID,
          roleID: collectionMemberRoles.roleID
        })
        .from(collectionMemberRoles)
        .where(eq(collectionMemberRoles.membershipID, principal.id))
    : database
        .select({
          collectionID: collectionGroupRoles.collectionID,
          roleID: collectionGroupRoles.roleID
        })
        .from(collectionGroupRoles)
        .where(eq(collectionGroupRoles.groupID, principal.id));
};
const replaceGrants = async (
  database: DatabaseClient,
  workspaceID: string,
  principal: GrantPrincipal,
  grants: CollectionGrant[]
): Promise<void> => {
  const rows = grants.map((grant) => ({ ...grant, workspaceID }));

  if (principal.kind === "member") {
    await database
      .delete(collectionMemberRoles)
      .where(
        and(
          eq(collectionMemberRoles.workspaceID, workspaceID),
          eq(collectionMemberRoles.membershipID, principal.id)
        )
      );

    if (rows.length > 0) {
      await database
        .insert(collectionMemberRoles)
        .values(rows.map((row) => ({ ...row, membershipID: principal.id })));
    }

    return;
  }

  await database
    .delete(collectionGroupRoles)
    .where(
      and(
        eq(collectionGroupRoles.workspaceID, workspaceID),
        eq(collectionGroupRoles.groupID, principal.id)
      )
    );

  if (rows.length > 0) {
    await database
      .insert(collectionGroupRoles)
      .values(rows.map((row) => ({ ...row, groupID: principal.id })));
  }
};
/** Replaces a member's or group's visible grants; returns the collection IDs that changed. */
const setPrincipalGrants = async (input: SetPrincipalGrantsInput): Promise<string[]> => {
  const workspaceID = toUUID(input.auth.workspaceID);
  const previous = await loadGrants(input.database, input.principal);
  const isVisible = ({ collectionID }: CollectionGrant) => {
    return input.authorization.canAccessCollection(collectionID);
  };
  const visiblePrevious = previous.filter(isVisible);

  if (!input.grants.every(isVisible)) {
    throw new ORPCError("BAD_REQUEST", { message: "One or more collections could not be found" });
  }

  const resolved = await resolveCollectionGrants(
    input.auth,
    input.database,
    input.grants,
    input.target,
    visiblePrevious
  );
  const resolvedKeys = new Set(
    resolved.map(({ collectionID, roleID }) => `${collectionID}:${roleID}`)
  );
  const removed = visiblePrevious.filter(({ collectionID, roleID }) => {
    return !resolvedKeys.has(`${collectionID}:${roleID}`);
  });

  await assertRemovedGrantsDelegation(input.auth, input.database, removed, input.target);

  const grants = [...resolved, ...previous.filter((grant) => !isVisible(grant))];

  await assertNoActiveSchemaMigration(input.database, workspaceID, {
    collections: [...previous, ...grants].map(({ collectionID }) => ({
      action: "collection:manage-restricted-access",
      collectionID
    }))
  });
  await replaceGrants(input.database, workspaceID, input.principal, grants);

  return [
    ...new Set([...previous, ...grants].map(({ collectionID }) => toCollectionID(collectionID)))
  ];
};
/** Managing an invite (resend, revoke) needs every collection it grants to be visible. */
const assertInviteGrantsVisible = async (
  database: DatabaseClient,
  authorization: AuthorizedCollectionTree,
  invitationID: string
): Promise<void> => {
  // Trashed collections aren't in the tree; their grants don't count.
  const rows = await database
    .select({ collectionID: collectionInvitationRoles.collectionID })
    .from(collectionInvitationRoles)
    .innerJoin(collections, eq(collections.id, collectionInvitationRoles.collectionID))
    .where(
      and(eq(collectionInvitationRoles.invitationID, invitationID), isNull(collections.deletedAt))
    );

  if (rows.every(({ collectionID }) => authorization.canAccessCollection(collectionID))) return;

  throw new ORPCError("FORBIDDEN", {
    message: "You can't manage an invitation to collections you can't access"
  });
};
/** A member's or group's grants on collections the manager can see, by short ID. */
const loadVisibleGrants = async (
  database: DatabaseClient,
  authorization: AuthorizedCollectionTree,
  principal: GrantPrincipal
) => {
  const visibleCollections = new Map(authorization.collections.map((item) => [item.id, item]));
  const grants = await loadGrants(database, principal);

  return grants.flatMap(({ collectionID, roleID }) => {
    const collection = visibleCollections.get(toCollectionID(collectionID));

    return collection
      ? [
          {
            collectionID: collection.id,
            roleID: toRoleID(roleID),
            restricted: collection.restricted
          }
        ]
      : [];
  });
};
const assertGroup = async (database: DatabaseClient, workspaceID: string, groupID: string) => {
  const [group] = await database
    .select({ id: groups.id })
    .from(groups)
    .where(and(eq(groups.id, groupID), eq(groups.workspaceID, workspaceID)));

  if (!group) throw new ORPCError("NOT_FOUND", { message: "Group not found" });
};
/** The users in the groups, by short ID. */
const loadGroupUserIDs = async (
  database: DatabaseClient,
  workspaceID: string,
  groupIDs: string[]
): Promise<string[]> => {
  if (groupIDs.length === 0) return [];

  const rows = await database
    .selectDistinct({ userID: memberships.userID })
    .from(groupMembers)
    .innerJoin(memberships, eq(memberships.id, groupMembers.membershipID))
    .where(and(eq(groupMembers.workspaceID, workspaceID), inArray(groupMembers.groupID, groupIDs)));

  return rows.map(({ userID }) => toUserID(userID));
};

export {
  assertGrantsDelegation,
  assertGrantsOutsideRestricted,
  assertGroup,
  assertInviteGrantsVisible,
  assertRemovedGrantsDelegation,
  loadGrantPermissions,
  loadGroupUserIDs,
  loadVisibleGrants,
  resolveCollectionGrants,
  setPrincipalGrants
};
export type { CollectionGrant };
