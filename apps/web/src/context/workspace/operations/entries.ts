import { getAvailableContentName } from "#web/lib/validation/content-name";
import { type Entry, client } from "#web/lib/api";
import { generateUUID, toEntryID } from "#web/lib/primitives";
import { LexoRank } from "lexorank";
import { createMemo, createSignal } from "solid-js";
import { type WorkspaceContentOperationsInput } from "./types";

interface UpdateEntryOptions {
  confirmedDataLoss?: boolean;
}

const createEntryOperations = (input: WorkspaceContentOperationsInput) => {
  const { entriesCollection } = input;
  const pendingCreates = new Map<string, Promise<unknown>>();
  const [lastCreatedID, setLastCreatedID] = createSignal<string>();
  const getEntries = createMemo(() => entriesCollection().find().fetch());
  const entriesByID = createMemo(() => new Map(getEntries().map((entry) => [entry.id, entry])));
  const entriesByCollectionID = createMemo(() => {
    const groups = new Map<string | null, Entry[]>();

    for (const entry of getEntries()) {
      const collectionID = entry.collectionID ?? null;
      const group = groups.get(collectionID);

      if (group) group.push(entry);
      else groups.set(collectionID, [entry]);
    }

    return groups;
  });
  const getEntriesInCollection = (collectionID: string | null) => {
    return [...(entriesByCollectionID().get(collectionID) ?? [])].sort((a, b) => {
      return b.order.localeCompare(a.order) || a.id.localeCompare(b.id);
    });
  };
  const getEntry = (id: string) => {
    return entriesByID().get(id);
  };
  const applyEntryCreate = (entry: Entry) => {
    const entries = entriesCollection();
    const current = entries.findOne({ id: entry.id });

    entries.replaceOne({ id: entry.id }, { ...entry, ...(current || {}) }, { upsert: true });
  };
  const applyEntryUpdate = (entryID: string, props: Partial<Entry>) => {
    entriesCollection().updateOne({ id: entryID }, { $set: props });
  };
  const applyEntryDelete = (entryIDs: string[]) => {
    entriesCollection().removeMany({ id: { $in: entryIDs } });
  };
  const getEntryDropOrders = (input: {
    collectionID: string | null;
    targetEntryID?: string;
    edge?: "top" | "bottom" | null;
    entryIDs: string[];
  }) => {
    const movingEntryIDs = new Set(input.entryIDs);
    const siblings = getEntriesInCollection(input.collectionID).filter((entry) => {
      return !movingEntryIDs.has(entry.id);
    });
    const targetIndex = input.targetEntryID
      ? siblings.findIndex((entry) => entry.id === input.targetEntryID)
      : -1;
    const insertIndex =
      targetIndex === -1 ? 0 : input.edge === "bottom" ? targetIndex + 1 : targetIndex;
    const before = siblings[insertIndex - 1];
    const after = siblings[insertIndex];
    const orders = new Array<string>(input.entryIDs.length);
    let lowerBoundary = after ? LexoRank.parse(after.order) : null;
    const upperBoundary = before ? LexoRank.parse(before.order) : null;

    for (let index = input.entryIDs.length - 1; index >= 0; index -= 1) {
      const nextRank = upperBoundary
        ? lowerBoundary
          ? lowerBoundary.between(upperBoundary)
          : upperBoundary.genPrev()
        : lowerBoundary
          ? lowerBoundary.genNext()
          : LexoRank.middle();

      orders[index] = nextRank.toString();
      lowerBoundary = nextRank;
    }

    return orders;
  };
  const createEntry = (collectionID?: string, template?: Entry): Entry | undefined => {
    const firstSibling = getEntriesInCollection(collectionID ?? null)[0];
    const id = toEntryID(generateUUID());
    const entry: Entry = {
      id,
      order: firstSibling
        ? `${LexoRank.parse(firstSibling.order).genNext()}`
        : `${LexoRank.middle()}`,
      name: getAvailableContentName(
        {
          entries: input.entriesCollection().find({}, { reactive: false }).fetch(),
          collections: input.collectionsCollection().find({}, { reactive: false }).fetch()
        },
        { id, kind: "entry", parentID: collectionID, name: template?.name ?? "Untitled" }
      ),
      collectionID
    };

    applyEntryCreate(entry);
    setLastCreatedID(id);

    const createRequest = client.entries
      .create({ ...entry, ...(template && { templateID: template.id }) })
      .then((createdEntry) => {
        const current = entriesCollection().findOne({ id: entry.id });

        if (current?.name === entry.name) applyEntryUpdate(entry.id, { name: createdEntry.name });

        if (current?.order === entry.order && current.collectionID === entry.collectionID) {
          applyEntryUpdate(entry.id, { order: createdEntry.order });
        }
      });

    pendingCreates.set(entry.id, createRequest);
    createRequest
      .catch(() => {
        applyEntryDelete([entry.id]);
      })
      .finally(() => {
        pendingCreates.delete(entry.id);
      });

    return entry;
  };
  const whenEntryCreated = async (entryID: string) => {
    await pendingCreates.get(entryID)?.catch(() => undefined);
  };
  const updateEntry = (
    entryID: string,
    props: Partial<Entry>,
    options: UpdateEntryOptions = {}
  ) => {
    const entries = entriesCollection();
    const original = entries.findOne({ id: entryID });
    let moveResult: Awaited<ReturnType<typeof client.entries.move>> | undefined;

    if (!original) return Promise.resolve(undefined);

    const updated = { ...original, ...props };
    const apiCalls: Array<Promise<unknown>> = [];
    const afterCreate = <T>(request: () => Promise<T>) => {
      const pendingCreate = pendingCreates.get(entryID);

      return pendingCreate ? pendingCreate.then(request) : request();
    };

    if ("name" in props) {
      apiCalls.push(afterCreate(() => client.entries.update({ id: entryID, name: updated.name })));
    }

    if ("order" in props || "collectionID" in props) {
      apiCalls.push(
        afterCreate(() =>
          client.entries
            .move({
              id: entryID,
              order: updated.order,
              collectionID: updated.collectionID ?? null,
              confirmedDataLoss: options.confirmedDataLoss
            })
            .then((result) => {
              const current = entries.findOne({ id: entryID });

              if (current?.order === updated.order && result.order !== updated.order) {
                applyEntryUpdate(entryID, { order: result.order });
              }

              moveResult = result;
            })
        )
      );
    }

    if (apiCalls.length === 0) return Promise.resolve(undefined);

    applyEntryUpdate(entryID, props);

    return Promise.all(apiCalls)
      .then(() => moveResult)
      .catch((error) => {
        if (entries.findOne({ id: entryID })) {
          entries.replaceOne({ id: entryID }, original, { upsert: true });
        }

        throw error;
      });
  };
  const deleteEntries = (entryIDs: string[]) => {
    if (entryIDs.length === 0) return;

    const entries = entriesCollection();
    const deletedEntries = entryIDs.flatMap((id) => {
      const entry = entries.findOne({ id });

      return entry ? [entry] : [];
    });

    input.onEntriesDeleting?.(deletedEntries);
    applyEntryDelete(entryIDs);

    client.entries.bulkDelete({ ids: entryIDs }).catch(() => {
      input.onEntriesDeleteFailed?.(deletedEntries);
      entries.batch(() => {
        for (const entry of deletedEntries) {
          entries.replaceOne({ id: entry.id }, entry, { upsert: true });
        }
      });
    });
  };

  return {
    entriesByCollectionID,
    getEntriesInCollection,
    getEntry,
    applyEntryCreate,
    applyEntryUpdate,
    applyEntryDelete,
    getEntryDropOrders,
    createEntry,
    lastCreatedID,
    whenEntryCreated,
    updateEntry,
    deleteEntries
  };
};

export { createEntryOperations };
