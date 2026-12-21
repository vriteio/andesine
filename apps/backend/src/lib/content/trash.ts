import {
  collections,
  entries,
  publishingSnapshotCollections,
  publishingSnapshotEntries,
  type DatabaseTransaction as Database
} from "@andesine/server/database";
import { toCollectionID, toEntryID, toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { isHiddenCollectionName } from "@andesine/contracts/content";
import { and, eq, isNotNull } from "drizzle-orm";

interface TrashItem {
  id: string;
  kind: "entry" | "collection";
  name: string;
  /** The old parent collection; null for an entry at the root. */
  containerID: string | null;
  deletedAt: Date;
  /** The deleted collection that this item was deleted with, shown as its parent in the trash. */
  trashParentID: string | null;
  /** The old name path, e.g. /Docs/Guides/Setup. */
  path: string;
}
interface TrashCollectionRow {
  id: string;
  name: string;
  parentID: string | null;
  deletedAt: Date | null;
}
interface Trash {
  rootID: string;
  items: TrashItem[];
  get(id: string): TrashItem | undefined;
  /** The item and what was deleted with it, parents first. */
  getSubtree(id: string): TrashItem[];
  /** Whether a collection exists and isn't deleted. */
  isLiveCollection(id: string): boolean;
  /** Where an item goes when its old place is gone: its built-in, else the top level. */
  getFallbackParentID(item: TrashItem): string | null;
}

type TrashEventItem = Pick<TrashItem, "kind" | "deletedAt">;

const DAY_MS = 86_400_000;

// shortcut: loads every collection and deleted entry, with no paging; page it when trashes get large.
const loadTrash = async (database: Database, workspaceID: string): Promise<Trash> => {
  const collectionRows: TrashCollectionRow[] = await database
    .select({
      id: collections.id,
      name: collections.name,
      parentID: collections.parentID,
      deletedAt: collections.deletedAt
    })
    .from(collections)
    .where(eq(collections.workspaceID, workspaceID));
  const entryRows = await database
    .select({
      id: entries.id,
      name: entries.name,
      collectionID: entries.collectionID,
      deletedAt: entries.deletedAt
    })
    .from(entries)
    .where(and(eq(entries.workspaceID, workspaceID), isNotNull(entries.deletedAt)));
  const rootID = collectionRows.find((row) => !row.parentID && !row.deletedAt)?.id ?? "";
  const collectionsByID = new Map(collectionRows.map((row) => [row.id, row]));
  const getPath = (containerID: string | null, name: string) => {
    const names = [name];
    let row = containerID ? collectionsByID.get(containerID) : undefined;

    while (row?.parentID) {
      names.unshift(row.name);
      row = collectionsByID.get(row.parentID);
    }

    return `/${names.join("/")}`;
  };
  const toItem = (
    id: string,
    kind: TrashItem["kind"],
    name: string,
    containerID: string | null,
    deletedAt: Date
  ): TrashItem => {
    const container = containerID ? collectionsByID.get(containerID) : undefined;
    const deletedTogether = container?.deletedAt?.getTime() === deletedAt.getTime();

    return {
      id,
      kind,
      name,
      containerID: containerID === rootID ? null : containerID,
      deletedAt,
      trashParentID: deletedTogether ? container!.id : null,
      path: getPath(containerID, name)
    };
  };
  const items = [
    ...collectionRows.flatMap((row) => {
      return row.deletedAt && row.parentID
        ? [toItem(row.id, "collection", row.name, row.parentID, row.deletedAt)]
        : [];
    }),
    ...entryRows.map((row) => {
      return toItem(row.id, "entry", row.name, row.collectionID, row.deletedAt!);
    })
  ];
  const itemsByID = new Map(items.map((item) => [item.id, item]));
  const childrenByID = new Map<string, TrashItem[]>();

  for (const item of items) {
    if (!item.trashParentID) continue;

    const siblings = childrenByID.get(item.trashParentID) ?? [];

    siblings.push(item);
    childrenByID.set(item.trashParentID, siblings);
  }

  const getSubtree = (id: string): TrashItem[] => {
    const item = itemsByID.get(id);
    const children = childrenByID.get(id) ?? [];

    return item ? [item, ...children.flatMap((child) => getSubtree(child.id))] : [];
  };
  const isLiveCollection = (id: string) => {
    const row = collectionsByID.get(id);

    return Boolean(row && !row.deletedAt);
  };
  const getFallbackParentID = (item: TrashItem) => {
    let row = item.containerID ? collectionsByID.get(item.containerID) : undefined;

    while (row && row.parentID !== rootID) {
      row = row.parentID ? collectionsByID.get(row.parentID) : undefined;
    }

    const builtIn = row && !row.deletedAt && isHiddenCollectionName(row.name);

    return builtIn ? row!.id : item.kind === "collection" ? rootID : null;
  };

  return {
    rootID,
    items,
    get: (id) => itemsByID.get(id),
    getSubtree,
    isLiveCollection,
    getFallbackParentID
  };
};

/** Trash items that a published version still uses, with their deleted parents, as those can't be removed yet. */
const loadPublishedTrashIDs = async (
  database: Database,
  workspaceID: string,
  trash: Trash
): Promise<Set<string>> => {
  const [entryRows, collectionRows] = await Promise.all([
    database
      .selectDistinct({ id: publishingSnapshotEntries.entryID })
      .from(publishingSnapshotEntries)
      .innerJoin(entries, eq(entries.id, publishingSnapshotEntries.entryID))
      .where(and(eq(entries.workspaceID, workspaceID), isNotNull(entries.deletedAt))),
    database
      .selectDistinct({ id: publishingSnapshotCollections.collectionID })
      .from(publishingSnapshotCollections)
      .innerJoin(collections, eq(collections.id, publishingSnapshotCollections.collectionID))
      .where(and(eq(collections.workspaceID, workspaceID), isNotNull(collections.deletedAt)))
  ]);
  const publishedIDs = new Set<string>();

  // A permanent delete removes an item with what was deleted with it, so a used item blocks those.
  for (const { id } of [...entryRows, ...collectionRows]) {
    let item = trash.get(id);

    while (item && !publishedIDs.has(item.id)) {
      publishedIDs.add(item.id);
      item = item.trashParentID ? trash.get(item.trashParentID) : undefined;
    }
  }

  return publishedIDs;
};
const getTrashEventProperties = (item: TrashEventItem) => {
  return {
    kind: item.kind,
    days_in_trash: Math.floor((Date.now() - item.deletedAt.getTime()) / DAY_MS)
  };
};
const getIDsOfKind = (items: TrashItem[], kind: TrashItem["kind"]) => {
  return items.flatMap((item) => (item.kind === kind ? [item.id] : []));
};
const toTrashItemID = (item: Pick<TrashItem, "id" | "kind">) => {
  return item.kind === "entry" ? toEntryID(item.id) : toCollectionID(item.id);
};
/** The trash items of short IDs; an ID that isn't in the trash, or has the other kind's prefix, isn't found. */
const getTrashItems = (trash: Trash, ids: string[]): TrashItem[] => {
  return ids.map((id) => {
    const item = trash.get(toUUID(id));
    const otherKind = item && id.includes("_") && toTrashItemID(item) !== id;

    if (!item || otherKind) throw new ORPCError("NOT_FOUND");

    return item;
  });
};
/** The selected items without those that another selected item was deleted with. */
const getTrashRoots = (trash: Trash, ids: string[]): TrashItem[] => {
  const selected = new Set(ids);
  const isCovered = (item: TrashItem): boolean => {
    const parent = item.trashParentID ? trash.get(item.trashParentID) : undefined;

    return Boolean(parent && (selected.has(parent.id) || isCovered(parent)));
  };

  return [...selected].flatMap((id) => {
    const item = trash.get(id);

    return item && !isCovered(item) ? [item] : [];
  });
};

export {
  getIDsOfKind,
  getTrashEventProperties,
  getTrashItems,
  getTrashRoots,
  loadPublishedTrashIDs,
  loadTrash,
  toTrashItemID
};
export type { Trash, TrashEventItem, TrashItem };
