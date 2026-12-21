import { collections, type DatabaseClient } from "@andesine/server/database";
import { type Collection } from "@andesine/contracts/entities";
import { isHiddenCollectionName } from "@andesine/contracts/content";
import { toCollectionID, toUUID } from "@andesine/contracts/primitives";
import { and, asc, eq, isNull } from "drizzle-orm";

type CollectionRow = typeof collections.$inferSelect;

const mapCollectionTree = (rows: CollectionRow[]): Collection[] => {
  const byID = new Map(rows.map((row) => [row.id, row]));
  const children = new Map<string, CollectionRow[]>();

  for (const row of rows) {
    if (!row.parentID) continue;
    const existing = children.get(row.parentID) || [];

    existing.push(row);
    children.set(row.parentID, existing);
  }

  return rows.map((row) => {
    const ancestors: string[] = [];
    let parent = row.parentID ? byID.get(row.parentID) : undefined;
    let topLevel = row.parentID ? row : undefined;

    while (parent?.parentID) {
      ancestors.unshift(toCollectionID(parent.id));
      topLevel = parent;
      parent = byID.get(parent.parentID);
    }

    return {
      id: toCollectionID(row.id),
      name: row.name,
      restricted: row.restricted,
      hidden: Boolean(topLevel && isHiddenCollectionName(topLevel.name)),
      ancestors,
      descendants: (children.get(row.id) || []).map((child) => toCollectionID(child.id))
    };
  });
};
const loadCollectionTree = async (
  workspaceID: string,
  includeDeleted = false,
  database: DatabaseClient
) => {
  const filters = [eq(collections.workspaceID, toUUID(workspaceID))];

  if (!includeDeleted) {
    filters.push(isNull(collections.deletedAt));
  }

  const rows = await database
    .select()
    .from(collections)
    .where(and(...filters))
    .orderBy(asc(collections.rank), asc(collections.id));

  return { rows, collections: mapCollectionTree(rows) };
};

export { loadCollectionTree };
