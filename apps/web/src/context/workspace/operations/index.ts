import { TREE_ROOT_ID } from "@andesine/components/tree";
import { createCollectionOperations } from "./collections";
import { createEntryOperations } from "./entries";
import { type ContentTree, type WorkspaceContentOperationsInput } from "./types";

interface ContentMove {
  entryIDs: string[];
  collectionIDs: string[];
  collectionID: string | null;
}

const createWorkspaceContentOperations = (input: WorkspaceContentOperationsInput) => {
  const entryOperations = createEntryOperations(input);
  const collectionOperations = createCollectionOperations(input);
  const getContentTreeLevel = (ancestorID: string | null) => ({
    collections: () => collectionOperations.getCollectionsInParent(ancestorID),
    entries: () => entryOperations.getEntriesInCollection(ancestorID)
  });
  const splitContentIDs = (ids: string[]) => {
    const collectionIDs = collectionOperations.getCollectionIDs();

    return ids.reduce(
      (result, id) => {
        if (collectionIDs[id]) {
          result.collections.push(id);
        } else if (entryOperations.getEntry(id)) {
          result.entries.push(id);
        }

        return result;
      },
      { entries: [] as string[], collections: [] as string[] }
    );
  };
  const getBuiltInID = (name: string) => {
    return collectionOperations
      .getVisibleCollections()
      .find((collection) => collection.ancestors.length === 0 && collection.name === name)?.id;
  };
  /** The name of the built-in that is or holds the collection. */
  const getBuiltInName = (collectionID: string | null) => {
    const builtInID = collectionOperations.getHiddenCollectionID(collectionID);

    return builtInID ? collectionOperations.getCollection(builtInID)?.name : undefined;
  };
  const getTemplates = () => {
    return input
      .entriesCollection()
      .find()
      .fetch()
      .filter((entry) => getBuiltInName(entry.collectionID ?? null) === ".Templates")
      .sort((a, b) => a.name.localeCompare(b.name));
  };
  const getVisibleEntries = () => {
    return input
      .entriesCollection()
      .find()
      .fetch()
      .filter((entry) => !collectionOperations.getHiddenCollectionID(entry.collectionID ?? null));
  };
  // Items move only within one built-in, or among visible collections, and never into .Trash.
  const canMoveContent = (move: ContentMove) => {
    const targetID = collectionOperations.getHiddenCollectionID(move.collectionID);
    const sourceIDs = [
      ...move.collectionIDs.map(collectionOperations.getHiddenCollectionID),
      ...move.entryIDs.map((entryID) => {
        return collectionOperations.getHiddenCollectionID(
          entryOperations.getEntry(entryID)?.collectionID ?? null
        );
      })
    ];
    const movesBuiltIn = move.collectionIDs.some((id) => {
      return collectionOperations.getHiddenCollectionID(id) === id;
    });
    const intoTrash = getBuiltInName(move.collectionID) === ".Trash";

    return !movesBuiltIn && !intoTrash && sourceIDs.every((sourceID) => sourceID === targetID);
  };
  const deleteContent = (ids: string[]) => {
    const { entries, collections } = splitContentIDs(ids);
    const expandedCollectionIDs = collectionOperations.getCollectionDescendantIDs(collections);
    const nestedEntryIDs = collectionOperations.getEntryIDsInCollections(expandedCollectionIDs);
    const nestedEntryIDSet = new Set(nestedEntryIDs);

    entryOperations.deleteEntries(entries.filter((id) => !nestedEntryIDSet.has(id)));
    collectionOperations.deleteCollections(expandedCollectionIDs);
  };
  const getContentTree = (): ContentTree => {
    const collections = collectionOperations.getVisibleCollections();
    const rootCollection = collectionOperations.getRootCollection();
    const collectionsByID = new Map(collections.map((collection) => [collection.id, collection]));
    const collectionsByParent = new Map<string, typeof collections>();
    const tree: ContentTree = {};

    for (const collection of collections) {
      const parentID = collectionOperations.getCollectionParentID(collection) ?? TREE_ROOT_ID;

      collectionsByParent.set(parentID, [...(collectionsByParent.get(parentID) ?? []), collection]);
      tree[collection.id] = {
        items: [],
        levels: []
      };
    }

    for (const levelID of new Set([
      TREE_ROOT_ID,
      ...collections.map((collection) => collection.id),
      ...collectionsByParent.keys(),
      ...[...entryOperations.entriesByCollectionID().keys()].map((id) => id ?? TREE_ROOT_ID)
    ])) {
      const parentCollection =
        levelID === TREE_ROOT_ID ? rootCollection : collectionsByID.get(levelID);

      tree[levelID] = {
        levels: collectionOperations
          .sortCollections(collectionsByParent.get(levelID) ?? [], parentCollection?.descendants)
          .map((collection) => collection.id),
        items: entryOperations
          .getEntriesInCollection(levelID === TREE_ROOT_ID ? null : levelID)
          .map((entry) => entry.id)
      };
    }

    return tree;
  };

  return {
    tree: {
      getLevel: ({ parentID }: { parentID: string | null }) => getContentTreeLevel(parentID),
      getMap: getContentTree,
      splitIDs: ({ ids }: { ids: string[] }) => splitContentIDs(ids),
      canMove: canMoveContent,
      delete: ({ ids }: { ids: string[] }) => deleteContent(ids)
    },
    entries: {
      get: ({ entryID }: { entryID: string }) => entryOperations.getEntry(entryID),
      getInCollection: ({ collectionID }: { collectionID: string | null }) =>
        entryOperations.getEntriesInCollection(collectionID),
      getDropOrders: entryOperations.getEntryDropOrders,
      create: ({ collectionID, templateID }: { collectionID?: string; templateID?: string } = {}) =>
        entryOperations.createEntry(
          collectionID,
          templateID ? entryOperations.getEntry(templateID) : undefined
        ),
      getLastCreatedID: entryOperations.lastCreatedID,
      whenCreated: ({ entryID }: { entryID: string }) => entryOperations.whenEntryCreated(entryID),
      getTemplates,
      getVisible: getVisibleEntries,
      update: ({
        entryID,
        updates,
        confirmedDataLoss
      }: {
        entryID: string;
        updates: Parameters<typeof entryOperations.updateEntry>[1];
        confirmedDataLoss?: boolean;
      }) => entryOperations.updateEntry(entryID, updates, { confirmedDataLoss }),
      delete: ({ entryIDs }: { entryIDs: string[] }) => entryOperations.deleteEntries(entryIDs)
    },
    collections: {
      get: ({ collectionID }: { collectionID: string }) =>
        collectionOperations.getCollection(collectionID),
      getIDs: collectionOperations.getCollectionIDs,
      getInParent: ({ parentID }: { parentID: string | null }) =>
        collectionOperations.getCollectionsInParent(parentID),
      getDropIndex: collectionOperations.getCollectionDropIndex,
      getRestrictionBoundaryID: ({ collectionID }: { collectionID: string | null }) =>
        collectionOperations.getCollectionRestrictionBoundaryID(collectionID),
      containsRestrictionRoot: ({ collectionID }: { collectionID: string }) =>
        collectionOperations.collectionContainsRestrictionRoot(collectionID),
      isRestricted: ({ collectionID }: { collectionID: string }) =>
        collectionOperations.isCollectionRestricted(collectionID),
      isBuiltIn: ({ collectionID }: { collectionID: string }) =>
        collectionOperations.getHiddenCollectionID(collectionID) === collectionID,
      isHidden: ({ collectionID }: { collectionID: string | null }) =>
        Boolean(collectionOperations.getHiddenCollectionID(collectionID)),
      getBuiltInName: ({ collectionID }: { collectionID: string | null }) =>
        getBuiltInName(collectionID),
      getBuiltInID: ({ name }: { name: string }) => getBuiltInID(name),
      isRestrictionRoot: ({ collectionID }: { collectionID: string }) =>
        collectionOperations.isCollectionRestrictionRoot(collectionID),
      getLastCreatedID: collectionOperations.lastCreatedID,
      create: ({ parentID }: { parentID?: string } = {}) =>
        collectionOperations.createCollection(parentID),
      update: ({
        collectionID,
        updates
      }: {
        collectionID: string;
        updates: Parameters<typeof collectionOperations.updateCollection>[1];
      }) => collectionOperations.updateCollection(collectionID, updates),
      setRestricted: ({
        collectionID,
        restricted
      }: {
        collectionID: string;
        restricted: boolean;
      }) => collectionOperations.setCollectionRestricted(collectionID, restricted),
      move: ({
        collectionID,
        parentID,
        index,
        confirmedDataLoss
      }: {
        collectionID: string;
        parentID: string | null;
        index?: number;
        confirmedDataLoss?: boolean;
      }) => collectionOperations.moveCollection(collectionID, parentID, index, confirmedDataLoss),
      delete: ({ collectionIDs }: { collectionIDs: string[] }) =>
        collectionOperations.deleteCollections(collectionIDs)
    },
    sync: {
      entries: {
        applyCreate: ({
          entry
        }: {
          entry: Parameters<typeof entryOperations.applyEntryCreate>[0];
        }) => entryOperations.applyEntryCreate(entry),
        applyUpdate: ({
          entryID,
          updates
        }: {
          entryID: string;
          updates: Parameters<typeof entryOperations.applyEntryUpdate>[1];
        }) => entryOperations.applyEntryUpdate(entryID, updates),
        applyDelete: ({ entryIDs }: { entryIDs: string[] }) =>
          entryOperations.applyEntryDelete(entryIDs)
      },
      collections: {
        applyCreate: ({
          collection
        }: {
          collection: Parameters<typeof collectionOperations.applyCollectionCreate>[0];
        }) => collectionOperations.applyCollectionCreate(collection),
        applyUpdate: ({
          collectionID,
          updates
        }: {
          collectionID: string;
          updates: Parameters<typeof collectionOperations.applyCollectionUpdate>[1];
        }) => collectionOperations.applyCollectionUpdate(collectionID, updates),
        applyMove: ({
          collectionID,
          parentID,
          index
        }: {
          collectionID: string;
          parentID: string | null;
          index?: number;
        }) => collectionOperations.applyCollectionMove(collectionID, parentID, index),
        applyDelete: ({ collectionIDs }: { collectionIDs: string[] }) =>
          collectionOperations.applyCollectionDelete(collectionIDs)
      }
    }
  };
};

export { createWorkspaceContentOperations };
export type { ContentTree };
