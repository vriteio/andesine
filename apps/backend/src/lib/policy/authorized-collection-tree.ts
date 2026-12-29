import {
  collectionGroupRoles,
  collectionMemberRoles,
  groupMembers,
  roles,
  type DatabaseClient as Database
} from "@andesine/server/database";
import { loadCollectionTree } from "@andesine/server/data";
import { type Collection, type KeyPermission, type Permission } from "@andesine/contracts/entities";
import { db } from "#backend/lib/adapters";
import { toCollectionID, toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, inArray } from "drizzle-orm";
import {
  type CollectionAccess,
  type CollectionAction,
  type EntryAction,
  coversRestrictedLineage,
  hasPermission
} from "@andesine/contracts/permissions";
import type { EntryAuthorizationSource } from "./authorized-entry-sources";
import { hasAuthPermission, isAdminAuthorization, isGuestAuthorization } from "./permissions";
import { getUserAuthorization, type VisitorAuthorization, type SessionData } from "./session";

interface AuthorizedCollectionNode {
  collectionActions: CollectionAction[];
  entryActions: EntryAction[];
  restrictedBoundaryIDs: string[];
}

interface AuthorizedCollectionTreeInput {
  allCollections: Collection[];
  auth: SessionData;
  permissionsByBoundaryID: Map<string, Permission[]>;
  publishingEnabledCollectionIDs: Set<string>;
}

interface LoadAuthorizedCollectionTreeInput {
  auth: SessionData;
  database?: Database;
  includeDeleted?: boolean;
  /** Loaded once for several members of the workspace. */
  collectionTree?: Awaited<ReturnType<typeof loadCollectionTree>>;
  /** Preloaded with `loadMembersBoundaryPermissions`. */
  membersBoundaryPermissions?: Map<string, Map<string, Permission[]>>;
}

interface SubtreeAccessSummary {
  canDelete: boolean;
  canPublish: boolean;
  canUnpublish: boolean;
  fullyVisible: boolean;
}

const COLLECTION_CONTENT_ACTIONS: CollectionAction[] = [
  "collection:create-child",
  "collection:update",
  "collection:move"
];
const ENTRY_CONTENT_ACTIONS: EntryAction[] = [
  "entry:create",
  "entry:update",
  "entry:move",
  "entry:delete",
  "comment:create",
  "comment:resolve",
  "version:read",
  "version:create",
  "version:update",
  "version:revert",
  "publishing:publish",
  "publishing:unpublish"
];
/** Guests edit existing entries only; they never change the tree, publish, or share. */
const GUEST_CONTENT_ACTIONS: EntryAction[] = [
  "entry:update",
  "comment:create",
  "comment:resolve",
  "version:read",
  "version:create",
  "version:update",
  "version:revert"
];

const hasGrantedPermission = (
  permissions: Array<KeyPermission | Permission>,
  required: KeyPermission | Permission
): boolean => {
  return permissions.some((permission) => hasPermission(permission, required));
};
const canReadAllRestrictedCollections = (auth: SessionData): boolean => {
  return hasAuthPermission(auth, "read:restricted_collections");
};
const getRestrictedBoundaryIDs = (
  collection: Collection,
  restrictedBoundaryIDs: Set<string>
): string[] => {
  return [...collection.ancestors, collection.id].filter((collectionID) => {
    return restrictedBoundaryIDs.has(collectionID);
  });
};
const isCollectionVisible = (
  auth: SessionData,
  collection: Collection,
  boundaryIDs: string[],
  permissionsByBoundaryID: Map<string, Permission[]>
): boolean => {
  if (canReadAllRestrictedCollections(auth) || boundaryIDs.length === 0) return true;

  if (auth.type === "key") {
    return coversRestrictedLineage([...collection.ancestors, collection.id], boundaryIDs, (id) => {
      return auth.key?.restrictedCollectionIDs?.includes(id) ?? false;
    });
  }

  if (!getUserAuthorization(auth) || auth.hideRestricted) return false;

  return boundaryIDs.every((boundaryID) => permissionsByBoundaryID.has(boundaryID));
};
const getUserCollectionPermissions = (
  auth: SessionData,
  boundaryIDs: string[],
  permissionsByBoundaryID: Map<string, Permission[]>
): Permission[] => {
  if (!getUserAuthorization(auth)) return [];
  if (canReadAllRestrictedCollections(auth) || boundaryIDs.length === 0) {
    return getUserAuthorization(auth)!.permissions;
  }

  const nearestBoundaryID = boundaryIDs[boundaryIDs.length - 1];

  return permissionsByBoundaryID.get(nearestBoundaryID) || [];
};
const getUserActions = (auth: SessionData, permissions: Permission[]): CollectionAccess => {
  if (!getUserAuthorization(auth)) {
    return { collectionActions: [], entryActions: [] };
  }

  const collectionActions: CollectionAction[] = ["collection:read"];
  const entryActions: EntryAction[] = ["entry:read", "publishing:read"];
  const canManageContent =
    isAdminAuthorization(auth) || hasGrantedPermission(permissions, "content");
  const canManagePublishing =
    isAdminAuthorization(auth) || hasGrantedPermission(permissions, "publishing");

  if (canManageContent) {
    collectionActions.push(...COLLECTION_CONTENT_ACTIONS);
    entryActions.push(...ENTRY_CONTENT_ACTIONS);
  }

  if (!canManageContent && hasGrantedPermission(permissions, "comments")) {
    entryActions.push("comment:create");
  }

  if (isAdminAuthorization(auth) || hasGrantedPermission(permissions, "sharing")) {
    entryActions.push("entry:share");
  }

  if (canManagePublishing) {
    collectionActions.push("collection:set-publishing");
  }

  if (hasAuthPermission(auth, "restricted_collections")) {
    collectionActions.push("collection:set-restricted", "collection:manage-restricted-access");
  }

  return { collectionActions, entryActions };
};
/** The deepest grant applies; every restricted collection on the path needs its own grant. */
const getGuestCollectionPermissions = (
  collection: Collection,
  restrictedBoundaryIDs: Set<string>,
  permissionsByGrantID: Map<string, Permission[]>
): Permission[] | null => {
  const lineage = [...collection.ancestors, collection.id];
  const grantID = [...lineage].reverse().find((collectionID) => {
    return permissionsByGrantID.has(collectionID);
  });
  // Also above the grant, e.g. a granted collection whose parent was restricted later.
  const ungrantedBoundary = lineage.some((collectionID) => {
    return restrictedBoundaryIDs.has(collectionID) && !permissionsByGrantID.has(collectionID);
  });

  if (!grantID || ungrantedBoundary) return null;

  return permissionsByGrantID.get(grantID)!;
};
/** Without a grant, only the root, which holds a guest's top-level collections. */
const getGuestActions = (permissions: Permission[] | null): CollectionAccess => {
  if (!permissions) return { collectionActions: ["collection:read"], entryActions: [] };

  const entryActions: EntryAction[] = ["entry:read", "publishing:read"];

  if (hasGrantedPermission(permissions, "content")) {
    entryActions.push(...GUEST_CONTENT_ACTIONS);
  } else if (hasGrantedPermission(permissions, "comments")) {
    entryActions.push("comment:create");
  }

  return { collectionActions: ["collection:read"], entryActions };
};
const reparentGuestCollections = (
  allCollections: Collection[],
  visibleIDs: Set<string>,
  rootID: string
): Collection[] => {
  const collectionsByID = new Map(allCollections.map((collection) => [collection.id, collection]));
  const childIDsByParentID = new Map<string, string[]>();
  const orderedIDs: string[] = [];
  const visit = (collectionID: string): void => {
    if (visibleIDs.has(collectionID)) orderedIDs.push(collectionID);

    collectionsByID.get(collectionID)?.descendants.forEach(visit);
  };
  // Ancestors leave out the root, as in the workspace tree.
  const getAncestors = (collection: Collection): string[] => {
    return collection.ancestors.filter((collectionID) => visibleIDs.has(collectionID));
  };

  visit(rootID);

  for (const collectionID of orderedIDs) {
    const ancestors = getAncestors(collectionsByID.get(collectionID)!);
    const parentID = collectionID === rootID ? null : (ancestors[ancestors.length - 1] ?? rootID);

    if (parentID) {
      childIDsByParentID.set(parentID, [...(childIDsByParentID.get(parentID) || []), collectionID]);
    }
  }

  return orderedIDs.map((collectionID) => {
    const collection = collectionsByID.get(collectionID)!;

    return {
      ...collection,
      ancestors: getAncestors(collection),
      descendants: childIDsByParentID.get(collectionID) || []
    };
  });
};
const getKeyActions = (auth: SessionData): CollectionAccess => {
  const permissions = auth.key?.permissions ?? auth.extension?.permissions;

  if (getUserAuthorization(auth) || !permissions) {
    return { collectionActions: [], entryActions: [] };
  }

  const collectionActions: CollectionAction[] = [];
  const entryActions: EntryAction[] = [];

  if (hasGrantedPermission(permissions, "read:collections")) {
    collectionActions.push("collection:read");
  }

  if (hasGrantedPermission(permissions, "collections")) {
    collectionActions.push(...COLLECTION_CONTENT_ACTIONS);
  }

  if (hasGrantedPermission(permissions, "read:entries")) {
    entryActions.push("entry:read");
  }

  if (hasGrantedPermission(permissions, "comments")) {
    entryActions.push("comment:create");
  }

  if (hasGrantedPermission(permissions, "sharing")) {
    entryActions.push("entry:share");
  }

  if (hasGrantedPermission(permissions, "entries")) {
    entryActions.push(
      "entry:create",
      "entry:update",
      "entry:move",
      "entry:delete",
      "comment:resolve"
    );
  }

  if (hasGrantedPermission(permissions, "read:versions")) {
    entryActions.push("version:read");
  }

  if (hasGrantedPermission(permissions, "read:publishing")) {
    entryActions.push("publishing:read");
  }

  if (hasGrantedPermission(permissions, "versions")) {
    entryActions.push("version:create", "version:update", "version:revert");
  }

  if (hasGrantedPermission(permissions, "publishing")) {
    collectionActions.push("collection:set-publishing");
    entryActions.push("publishing:publish", "publishing:unpublish");
  }

  return {
    collectionActions: [...new Set(collectionActions)],
    entryActions: [...new Set(entryActions)]
  };
};
const applySubtreeActions = (
  collectionID: string,
  collectionsByID: Map<string, Collection>,
  fullyVisibleCollectionIDs: Set<string>,
  nodesByCollectionID: Map<string, AuthorizedCollectionNode>,
  rootID: string
): SubtreeAccessSummary => {
  const collection = collectionsByID.get(collectionID);
  const node = nodesByCollectionID.get(collectionID);
  let canDelete = Boolean(
    node?.collectionActions.includes("collection:update") && collectionID !== rootID
  );
  let canPublish = Boolean(node?.entryActions.includes("publishing:publish"));
  let canUnpublish = Boolean(node?.entryActions.includes("publishing:unpublish"));
  let fullyVisible = Boolean(node);

  if (!collection) return { canDelete: false, canPublish, canUnpublish, fullyVisible: false };

  for (const childID of collection.descendants) {
    const childAccess = applySubtreeActions(
      childID,
      collectionsByID,
      fullyVisibleCollectionIDs,
      nodesByCollectionID,
      rootID
    );

    canDelete = canDelete && childAccess.canDelete;
    canPublish = canPublish || childAccess.canPublish;
    canUnpublish = canUnpublish || childAccess.canUnpublish;
    fullyVisible = fullyVisible && childAccess.fullyVisible;
  }

  if (node && canDelete) {
    node.collectionActions.push("collection:delete");
  }

  if (node && canPublish) {
    node.collectionActions.push("publishing:publish-tree");
  }

  if (node && canUnpublish) {
    node.collectionActions.push("publishing:unpublish-tree");
  }

  if (fullyVisible) {
    fullyVisibleCollectionIDs.add(collectionID);
  }

  return { canDelete, canPublish, canUnpublish, fullyVisible };
};
const createAuthorizedCollectionTree = (
  input: AuthorizedCollectionTreeInput
): AuthorizedCollectionTree => {
  const restrictedBoundaryIDs = new Set(
    input.allCollections
      .filter((collection) => collection.restricted)
      .map((collection) => collection.id)
  );
  const childCollectionIDs = new Set(
    input.allCollections.flatMap((collection) => collection.descendants)
  );
  const root = input.allCollections.find((collection) => {
    return !childCollectionIDs.has(collection.id);
  });
  const nodesByCollectionID = new Map<string, AuthorizedCollectionNode>();
  const fullyVisibleCollectionIDs = new Set<string>();

  if (!root) {
    return new AuthorizedCollectionTree(
      [],
      fullyVisibleCollectionIDs,
      nodesByCollectionID,
      input.publishingEnabledCollectionIDs,
      ""
    );
  }

  const collectionsByID = new Map(
    input.allCollections.map((collection) => [collection.id, collection])
  );

  const guest = isGuestAuthorization(input.auth);
  const assistantCollectionIDs =
    input.auth.assistant?.readableCollectionIDs &&
    new Set(input.auth.assistant.readableCollectionIDs);
  const notesCollectionID =
    input.auth.assistant?.canSaveNotes === false &&
    input.allCollections.find(({ name, ancestors }) => {
      return name === ".Agent" && ancestors.every((ancestorID) => ancestorID === root.id);
    })?.id;

  for (const collection of input.allCollections) {
    const boundaryIDs = getRestrictedBoundaryIDs(collection, restrictedBoundaryIDs);
    const guestHidden = guest && input.auth.hideRestricted && boundaryIDs.length > 0;
    const guestPermissions =
      guest && !guestHidden
        ? getGuestCollectionPermissions(
            collection,
            restrictedBoundaryIDs,
            input.permissionsByBoundaryID
          )
        : null;
    const guestRoot = guest && collection.id === root.id;
    const hidden = guest
      ? !guestPermissions && !guestRoot
      : !isCollectionVisible(input.auth, collection, boundaryIDs, input.permissionsByBoundaryID);

    const outsideAssistantScope =
      assistantCollectionIDs !== undefined && !assistantCollectionIDs.has(collection.id);

    if (hidden || (outsideAssistantScope && collection.id !== root.id)) continue;

    const access = guest
      ? getGuestActions(guestPermissions)
      : input.auth.type === "key" || input.auth.type === "extension"
        ? getKeyActions(input.auth)
        : getUserActions(
            input.auth,
            getUserCollectionPermissions(input.auth, boundaryIDs, input.permissionsByBoundaryID)
          );

    // The root leads to the readable collections.
    if (outsideAssistantScope) access.entryActions = [];

    if (notesCollectionID && [...collection.ancestors, collection.id].includes(notesCollectionID)) {
      access.collectionActions = ["collection:read"];
      access.entryActions = ["entry:read"];
    }

    if (collection.id === root.id) {
      access.collectionActions = access.collectionActions.filter((action) => {
        return (
          action !== "collection:update" &&
          action !== "collection:move" &&
          action !== "collection:set-restricted" &&
          action !== "collection:manage-restricted-access" &&
          action !== "collection:set-publishing"
        );
      });
    } else if (!collection.restricted) {
      access.collectionActions = access.collectionActions.filter((action) => {
        return action !== "collection:manage-restricted-access";
      });
    }

    nodesByCollectionID.set(collection.id, {
      collectionActions: access.collectionActions,
      entryActions: access.entryActions,
      restrictedBoundaryIDs: boundaryIDs
    });
  }

  applySubtreeActions(
    root.id,
    collectionsByID,
    fullyVisibleCollectionIDs,
    nodesByCollectionID,
    root.id
  );

  const visibleCollections = input.allCollections.filter((collection) => {
    return nodesByCollectionID.has(collection.id);
  });
  const collections = guest
    ? reparentGuestCollections(input.allCollections, new Set(nodesByCollectionID.keys()), root.id)
    : visibleCollections.map((collection) => ({
        ...collection,
        descendants: collection.descendants.filter((collectionID) => {
          return nodesByCollectionID.has(collectionID);
        })
      }));

  // Re-parenting drops hidden ancestors, so guests' collections keep the publishing they inherit.
  const publishingEnabledCollectionIDs = guest
    ? new Set(
        visibleCollections
          .filter((collection) => {
            return [...collection.ancestors, collection.id].some((collectionID) => {
              return input.publishingEnabledCollectionIDs.has(collectionID);
            });
          })
          .map((collection) => collection.id)
      )
    : input.publishingEnabledCollectionIDs;

  return new AuthorizedCollectionTree(
    collections,
    fullyVisibleCollectionIDs,
    nodesByCollectionID,
    publishingEnabledCollectionIDs,
    root.id,
    guest
  );
};
/** Collection-assigned permissions of the members (UUIDs), by membership UUID and boundary ID. */
const loadMembersBoundaryPermissions = async (
  workspaceID: string,
  membershipIDs: string[],
  database: Database
): Promise<Map<string, Map<string, Permission[]>>> => {
  const permissionsByMemberID = new Map<string, Map<string, Permission[]>>();

  if (!membershipIDs.length) return permissionsByMemberID;

  const [directAssignments, groupAssignments] = await Promise.all([
    database
      .select({
        membershipID: collectionMemberRoles.membershipID,
        collectionID: collectionMemberRoles.collectionID,
        permissions: roles.permissions
      })
      .from(collectionMemberRoles)
      .innerJoin(roles, eq(roles.id, collectionMemberRoles.roleID))
      .where(
        and(
          eq(collectionMemberRoles.workspaceID, workspaceID),
          inArray(collectionMemberRoles.membershipID, membershipIDs)
        )
      ),
    database
      .select({
        membershipID: groupMembers.membershipID,
        collectionID: collectionGroupRoles.collectionID,
        permissions: roles.permissions
      })
      .from(groupMembers)
      .innerJoin(
        collectionGroupRoles,
        and(
          eq(collectionGroupRoles.workspaceID, groupMembers.workspaceID),
          eq(collectionGroupRoles.groupID, groupMembers.groupID)
        )
      )
      .innerJoin(roles, eq(roles.id, collectionGroupRoles.roleID))
      .where(
        and(
          eq(groupMembers.workspaceID, workspaceID),
          inArray(groupMembers.membershipID, membershipIDs)
        )
      )
  ]);

  for (const assignment of [...directAssignments, ...groupAssignments]) {
    const permissionsByBoundaryID =
      permissionsByMemberID.get(assignment.membershipID) ?? new Map<string, Permission[]>();
    const boundaryID = toCollectionID(assignment.collectionID);
    const permissions = permissionsByBoundaryID.get(boundaryID) || [];

    permissionsByBoundaryID.set(boundaryID, [
      ...new Set([...permissions, ...assignment.permissions])
    ]);
    permissionsByMemberID.set(assignment.membershipID, permissionsByBoundaryID);
  }

  return permissionsByMemberID;
};
const loadAssignedBoundaryPermissions = async (
  auth: SessionData,
  database: Database,
  preloaded?: Map<string, Map<string, Permission[]>>
): Promise<Map<string, Permission[]>> => {
  if (!getUserAuthorization(auth) || canReadAllRestrictedCollections(auth)) return new Map();

  const workspaceID = toUUID(auth.workspaceID);
  const membershipID = toUUID(getUserAuthorization(auth)!.memberID);
  const permissionsByMemberID =
    preloaded ?? (await loadMembersBoundaryPermissions(workspaceID, [membershipID], database));

  return permissionsByMemberID.get(membershipID) ?? new Map();
};
/** For visitors' entry links, as the visitor tree covers its whole collection. */
const createEmptyCollectionTree = (): AuthorizedCollectionTree => {
  return new AuthorizedCollectionTree([], new Set(), new Map(), new Set(), "");
};
/** Only the shared entry's collection; services also check that requirements name the entry. */
const createVisitorCollectionTree = (visitor: VisitorAuthorization): AuthorizedCollectionTree => {
  const entryActions: EntryAction[] =
    visitor.access === "comment" ? ["entry:read", "comment:create"] : ["entry:read"];
  const node = { collectionActions: [], entryActions, restrictedBoundaryIDs: [] };

  return new AuthorizedCollectionTree(
    [],
    new Set(),
    new Map([[visitor.collectionID ?? "", node]]),
    new Set(),
    ""
  );
};
const loadAuthorizedCollectionTree = async (
  input: LoadAuthorizedCollectionTreeInput
): Promise<AuthorizedCollectionTree> => {
  if (input.auth.visitor) return createVisitorCollectionTree(input.auth.visitor);

  const database = input.database || db;
  const [tree, permissionsByBoundaryID] = await Promise.all([
    input.collectionTree ??
      loadCollectionTree(input.auth.workspaceID, input.includeDeleted, database),
    loadAssignedBoundaryPermissions(input.auth, database, input.membersBoundaryPermissions)
  ]);

  return createAuthorizedCollectionTree({
    allCollections: tree.collections,
    auth: input.auth,
    permissionsByBoundaryID,
    publishingEnabledCollectionIDs: new Set(
      tree.rows
        .filter((collection) => collection.publishingEnabled)
        .map((collection) => toCollectionID(collection.id))
    )
  });
};
class AuthorizedCollectionTree {
  readonly collections: Collection[];
  readonly rootID: string;
  /** A guest's tree, with granted collections re-parented under the root. */
  readonly guest: boolean;
  private readonly fullyVisibleCollectionIDs: Set<string>;
  private readonly nodesByCollectionID: Map<string, AuthorizedCollectionNode>;
  private readonly publishingEnabledCollectionIDs: Set<string>;

  constructor(
    collections: Collection[],
    fullyVisibleCollectionIDs: Set<string>,
    nodesByCollectionID: Map<string, AuthorizedCollectionNode>,
    publishingEnabledCollectionIDs: Set<string>,
    rootID: string,
    guest = false
  ) {
    this.collections = collections;
    this.guest = guest;
    this.fullyVisibleCollectionIDs = fullyVisibleCollectionIDs;
    this.nodesByCollectionID = nodesByCollectionID;
    this.publishingEnabledCollectionIDs = publishingEnabledCollectionIDs;
    this.rootID = rootID;
  }

  private resolveCollectionID(collectionID?: string | null): string {
    if (!collectionID) return this.rootID;

    return collectionID.includes("_") ? collectionID : toCollectionID(collectionID);
  }

  getAccess(collectionID?: string | null): CollectionAccess | null {
    const resolvedCollectionID = this.resolveCollectionID(collectionID);
    const node = this.nodesByCollectionID.get(resolvedCollectionID);

    if (!node) return null;

    return {
      collectionActions: [...node.collectionActions],
      entryActions: [...node.entryActions]
    };
  }

  canAccessCollection(collectionID?: string | null): boolean {
    return this.getAccess(collectionID) !== null;
  }

  isPublishingEnabled(collectionID?: string | null): boolean {
    const resolvedCollectionID = this.resolveCollectionID(collectionID);
    const collection = this.collections.find(({ id }) => id === resolvedCollectionID);
    const collectionIDs = [...(collection?.ancestors || []), resolvedCollectionID];

    return collectionIDs.some((id) => this.publishingEnabledCollectionIDs.has(id));
  }

  getRestrictedBoundaryID(collectionID?: string | null): string | undefined {
    const resolvedCollectionID = this.resolveCollectionID(collectionID);
    const boundaryIDs = this.nodesByCollectionID.get(resolvedCollectionID)?.restrictedBoundaryIDs;

    return boundaryIDs?.[boundaryIDs.length - 1];
  }

  canCollection(collectionID: string | null | undefined, action: CollectionAction): boolean {
    return this.getAccess(collectionID)?.collectionActions.includes(action) ?? false;
  }

  canEntry(collectionID: string | null | undefined, action: EntryAction): boolean {
    return this.getAccess(collectionID)?.entryActions.includes(action) ?? false;
  }

  private assertCollectionAccess(collectionID?: string | null): void {
    const resolvedCollectionID = this.resolveCollectionID(collectionID);
    const isExplicitRootID = Boolean(collectionID) && resolvedCollectionID === this.rootID;

    if (!isExplicitRootID && this.canAccessCollection(resolvedCollectionID)) return;

    throw new ORPCError("NOT_FOUND");
  }

  assertCollectionAction(collectionID: string | null | undefined, action: CollectionAction): void {
    this.assertCollectionAccess(collectionID);

    if (this.canCollection(collectionID, action)) return;

    throw new ORPCError("FORBIDDEN", {
      message: `Action is not allowed: ${action}`,
      data: {
        action,
        hints: [
          "Ask a workspace administrator to check your role and collection access for this action."
        ]
      }
    });
  }

  assertCollectionSources(collectionIDs: string[], action: CollectionAction): void {
    for (const collectionID of collectionIDs) {
      this.assertCollectionAction(collectionID, action);
    }
  }

  assertFullyVisibleSubtree(collectionID: string): void {
    const resolvedCollectionID = this.resolveCollectionID(collectionID);

    this.assertCollectionAccess(resolvedCollectionID);

    if (this.fullyVisibleCollectionIDs.has(resolvedCollectionID)) return;

    throw new ORPCError("FORBIDDEN", {
      message: "Full collection tree visibility is required",
      data: {
        hints: [
          "Use credentials that can access the entire affected collection tree, including restricted descendants."
        ]
      }
    });
  }

  assertEntryAction(collectionID: string | null | undefined, action: EntryAction): void {
    this.assertCollectionAccess(collectionID);

    if (this.canEntry(collectionID, action)) return;

    throw new ORPCError("FORBIDDEN", {
      message: `Action is not allowed: ${action}`,
      data: {
        action,
        hints: [
          "Ask a workspace administrator to check your role and collection access for this action."
        ]
      }
    });
  }

  assertEntrySources(sources: EntryAuthorizationSource[], action: EntryAction): void {
    for (const source of sources) {
      this.assertEntryAction(source.collectionID, action);
    }
  }

  filterEntryIDs(sources: EntryAuthorizationSource[], action: EntryAction): string[] {
    return sources
      .filter(({ collectionID }) => this.canEntry(collectionID, action))
      .map(({ id }) => id);
  }

  toAccessRecord(): Record<string, CollectionAccess> {
    return Object.fromEntries(
      [...this.nodesByCollectionID]
        .filter(([collectionID]) => collectionID !== this.rootID)
        .map(([collectionID, node]) => [
          collectionID,
          {
            collectionActions: [...node.collectionActions],
            entryActions: [...node.entryActions]
          }
        ])
    );
  }
}

export {
  AuthorizedCollectionTree,
  createEmptyCollectionTree,
  loadAuthorizedCollectionTree,
  loadMembersBoundaryPermissions
};
