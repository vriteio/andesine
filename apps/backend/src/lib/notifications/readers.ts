import { entries, memberships, roles, workspaces } from "@andesine/server/database";
import {
  toCollectionID,
  toMembershipID,
  toRoleID,
  toUserID,
  toUUID,
  toWorkspaceID
} from "@andesine/contracts/primitives";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { loadCollectionTree } from "@andesine/server/data";
import { db } from "#backend/lib/adapters";
import { getEffectivePlan } from "#backend/lib/billing";
import {
  type AuthorizedCollectionTree,
  loadAuthorizedCollectionTree,
  loadMembersBoundaryPermissions,
  type SessionData
} from "#backend/lib/policy";

/** Unique UUIDs of the membership IDs (short or UUID); malformed ones are dropped. */
const toMembershipUUIDs = (membershipIDs: string[]): string[] => {
  const uuids = membershipIDs.flatMap((id) => {
    try {
      return [toUUID(id)];
    } catch {
      return [];
    }
  });

  return [...new Set(uuids)];
};
/** Collection trees of the active memberships (UUIDs), by membership UUID. */
const loadReaderAuthorizations = async (
  workspaceID: string,
  membershipIDs: string[]
): Promise<Map<string, AuthorizedCollectionTree>> => {
  const ids = toMembershipUUIDs(membershipIDs);

  if (!ids.length) return new Map();

  const rows = await db
    .select({
      id: memberships.id,
      userID: memberships.userID,
      kind: memberships.kind,
      roleID: roles.id,
      baseRole: roles.baseRole,
      permissions: roles.permissions,
      subscriptionPlan: workspaces.subscriptionPlan
    })
    .from(memberships)
    .innerJoin(roles, eq(roles.id, memberships.roleID))
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceID))
    .where(
      and(
        eq(memberships.workspaceID, workspaceID),
        inArray(memberships.id, ids),
        isNull(memberships.deactivatedAt)
      )
    );

  const readers = rows.map((row) => ({
    ...row,
    admin: row.kind !== "guest" && row.baseRole === "admin",
    plan: getEffectivePlan(row.subscriptionPlan)
  }));
  // Like sign-in: the Free plan locks out everyone but admins.
  const allowed = readers.filter(({ admin, plan }) => admin || plan === "pro");

  if (!allowed.length) return new Map();

  const [collectionTree, membersBoundaryPermissions] = await Promise.all([
    loadCollectionTree(workspaceID, false, db),
    loadMembersBoundaryPermissions(
      workspaceID,
      allowed.map(({ id }) => id),
      db
    )
  ]);
  // Without collection grants, a tree depends only on the role, so members share it.
  const treesByRole = new Map<string, Promise<AuthorizedCollectionTree>>();
  const authorizations = await Promise.all(
    allowed.map(async (row) => {
      const guest = row.kind === "guest";
      const auth: SessionData = {
        id: `notification-reader:${row.id}`,
        type: "session",
        workspaceID: toWorkspaceID(workspaceID),
        subscriptionPlan: row.plan,
        session: {
          admin: row.admin,
          guest,
          memberID: toMembershipID(row.id),
          permissions: guest ? [] : row.permissions,
          roleID: toRoleID(row.roleID),
          userID: toUserID(row.userID)
        }
      };

      const roleKey = `${row.kind}:${row.roleID}`;
      const shared = !membersBoundaryPermissions.has(row.id);
      const tree =
        (shared ? treesByRole.get(roleKey) : undefined) ??
        loadAuthorizedCollectionTree({ auth, collectionTree, membersBoundaryPermissions });

      if (shared) treesByRole.set(roleKey, tree);

      return [row.id, await tree] as const;
    })
  );

  return new Map(authorizations);
};
/** The collection is a UUID, or null for the root. */
const canReadEntry = (authorization: AuthorizedCollectionTree, collectionID: string | null) => {
  return authorization.canEntry(collectionID && toCollectionID(collectionID), "entry:read");
};
/** Keeps the active memberships (UUIDs) that can read the entry. */
const filterEntryReaders = async (
  workspaceID: string,
  entryID: string,
  membershipIDs: string[]
): Promise<string[]> => {
  if (!membershipIDs.length) return [];

  const [entry] = await db
    .select({ collectionID: entries.collectionID })
    .from(entries)
    .where(
      and(
        eq(entries.id, toUUID(entryID)),
        eq(entries.workspaceID, workspaceID),
        isNull(entries.deletedAt)
      )
    );

  if (!entry) return [];

  const authorizations = await loadReaderAuthorizations(workspaceID, membershipIDs);

  return [...authorizations]
    .filter(([, authorization]) => canReadEntry(authorization, entry.collectionID))
    .map(([id]) => id);
};

export { canReadEntry, filterEntryReaders, loadReaderAuthorizations, toMembershipUUIDs };
