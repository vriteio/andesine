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

  if (!rows.length) return new Map();

  const collectionTree = await loadCollectionTree(workspaceID, false, db);
  const authorizations = await Promise.all(
    rows.map(async (row) => {
      const guest = row.kind === "guest";
      const auth: SessionData = {
        id: `notification-reader:${row.id}`,
        type: "session",
        workspaceID: toWorkspaceID(workspaceID),
        subscriptionPlan: getEffectivePlan(row.subscriptionPlan),
        session: {
          admin: !guest && row.baseRole === "admin",
          guest,
          memberID: toMembershipID(row.id),
          permissions: guest ? [] : row.permissions,
          roleID: toRoleID(row.roleID),
          userID: toUserID(row.userID)
        }
      };

      return [row.id, await loadAuthorizedCollectionTree({ auth, collectionTree })] as const;
    })
  );

  return new Map(authorizations);
};
/** Whether the tree allows reading entries of the collection (UUID or null). */
const canReadEntry = (authorization: AuthorizedCollectionTree, collectionID: string | null) => {
  return authorization.canEntry(collectionID && toCollectionID(collectionID), "entry:read");
};
/** Keeps the active memberships (UUIDs) that can read the entry. */
const filterEntryReaders = async (
  workspaceID: string,
  entryID: string,
  membershipIDs: string[]
): Promise<string[]> => {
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

  if (!entry || !membershipIDs.length) return [];

  const authorizations = await loadReaderAuthorizations(workspaceID, membershipIDs);

  return [...authorizations]
    .filter(([, authorization]) => canReadEntry(authorization, entry.collectionID))
    .map(([id]) => id);
};

export { canReadEntry, filterEntryReaders, loadReaderAuthorizations, toMembershipUUIDs };
