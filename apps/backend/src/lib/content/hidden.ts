import { collections, entries } from "@andesine/server/database";
import { isHiddenCollectionName, type HiddenCollectionName } from "@andesine/contracts/content";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { type NodePgDatabase } from "drizzle-orm/node-postgres";

interface HiddenScopeCollection {
  id: string;
  name: string;
  parentID: string | null;
}
interface HiddenScope {
  /** The built-in that is or holds the collection; the root and visible collections have none. */
  getHiddenCollection: (collectionID: string | null) => HiddenCollectionName | undefined;
  isBuiltInCollection: (collectionID: string) => boolean;
}

type HiddenScopeDatabase = Pick<NodePgDatabase, "select">;

// Feature names for messages; people may not have seen the built-ins in the explorer.
const HIDDEN_COLLECTION_LABELS: Record<HiddenCollectionName, string> = {
  ".Agent": "agent notes",
  ".Templates": "templates",
  ".Trash": "trash"
};

// Fixed and below any rank made later, so the backfill migration can use the same values.
const HIDDEN_COLLECTION_RANKS = ["0|000001:", "0|000002:", "0|000003:"];

const createHiddenScope = (rows: HiddenScopeCollection[]): HiddenScope => {
  const rootID = rows.find((row) => row.parentID === null)?.id;
  const byID = new Map(rows.map((row) => [row.id, row]));
  const getBuiltInName = (row: HiddenScopeCollection): HiddenCollectionName | undefined => {
    return row.parentID === rootID && isHiddenCollectionName(row.name) ? row.name : undefined;
  };
  const getHiddenCollection = (collectionID: string | null) => {
    let row = collectionID ? byID.get(collectionID) : undefined;

    while (row) {
      const name = getBuiltInName(row);

      if (name) return name;

      row = row.parentID ? byID.get(row.parentID) : undefined;
    }
  };
  const isBuiltInCollection = (collectionID: string): boolean => {
    const row = byID.get(collectionID);

    return Boolean(row && getBuiltInName(row));
  };

  return { getHiddenCollection, isBuiltInCollection };
};
const loadHiddenScope = async (
  database: HiddenScopeDatabase,
  workspaceID: string
): Promise<HiddenScope> => {
  const rows = await database
    .select({ id: collections.id, name: collections.name, parentID: collections.parentID })
    .from(collections)
    .where(and(eq(collections.workspaceID, workspaceID), isNull(collections.deletedAt)));

  return createHiddenScope(rows);
};
/** The built-in that holds the entry, e.g. `.Agent`; none for a visible or missing entry. */
const getEntryBuiltIn = async (
  database: HiddenScopeDatabase,
  workspaceID: string,
  entryID: string
): Promise<HiddenCollectionName | undefined> => {
  const [entry] = await database
    .select({ collectionID: entries.collectionID })
    .from(entries)
    .where(and(eq(entries.workspaceID, workspaceID), eq(entries.id, entryID)));

  if (!entry) return undefined;

  return (await loadHiddenScope(database, workspaceID)).getHiddenCollection(entry.collectionID);
};
const assertNotBuiltInCollection = (
  scope: HiddenScope,
  collectionID: string,
  action: "renamed" | "moved" | "deleted" | "given a schema"
): void => {
  if (!scope.isBuiltInCollection(collectionID)) return;

  throw new ORPCError("BAD_REQUEST", {
    message: `The ${HIDDEN_COLLECTION_LABELS[scope.getHiddenCollection(collectionID)!]} can't be ${action}`
  });
};
const assertCanAddToCollection = (scope: HiddenScope, collectionID: string | null): void => {
  if (scope.getHiddenCollection(collectionID) !== ".Trash") return;

  throw new ORPCError("BAD_REQUEST", {
    message: "Items can't be added to the trash",
    data: { hints: ["Delete an item to move it to the trash."] }
  });
};
const assertHiddenScopeMove = (
  scope: HiddenScope,
  sourceCollectionID: string | null,
  destinationCollectionID: string | null
): void => {
  const source = scope.getHiddenCollection(sourceCollectionID);
  const destination = scope.getHiddenCollection(destinationCollectionID);

  assertCanAddToCollection(scope, destinationCollectionID);

  if (source === destination) return;

  throw new ORPCError("BAD_REQUEST", {
    message: `Items can't be moved into or out of the ${HIDDEN_COLLECTION_LABELS[(source ?? destination)!]}`,
    data: { hints: ["Create the item in its place instead, or copy its content."] }
  });
};

export {
  getEntryBuiltIn,
  HIDDEN_COLLECTION_LABELS,
  HIDDEN_COLLECTION_RANKS,
  assertCanAddToCollection,
  assertHiddenScopeMove,
  assertNotBuiltInCollection,
  createHiddenScope,
  loadHiddenScope
};
export type { HiddenScope };
