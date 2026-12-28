import {
  alignEntrySchemas,
  getIDsOfKind,
  getTrashItems,
  getTrashRoots,
  loadTrash,
  type Trash,
  type TrashEventItem,
  type TrashItem
} from "#backend/lib/content";
import { prepareSchemaMigrationConnections } from "#backend/collaboration";
import { submitSchemaMigration } from "#backend/lib/queue";
import { type AuthorizedServiceInput, withAuthorization } from "#backend/lib/policy";
import { webhookRetentionPolicy } from "#backend/lib/webhooks/policy";
import {
  collections,
  entries,
  type DatabaseTransaction as Database
} from "@andesine/server/database";
import { getAvailableContentName } from "@andesine/server/content";
import {
  createEffectiveSchemaChange,
  type EffectiveSchemaChangePlan
} from "@andesine/server/schema";
import { createStructureWebhookRecorder } from "@andesine/server/webhooks/recording";
import { loadCollectionTree } from "@andesine/server/data";
import { type Collection, type Entry } from "@andesine/contracts/entities";
import {
  rankBetweenNeighbors,
  toCollectionID,
  toEntryID,
  toUUID
} from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";

interface RestoreTrashInput {
  ids: string[];
  confirmedDataLoss: boolean;
}
interface RestoredCollection {
  collection: Collection;
  parentID: string | null;
  index: number;
}
interface RestoredTrash {
  collections: RestoredCollection[];
  entries: Entry[];
  /** The selected items, without those restored with a selected parent. */
  items: TrashEventItem[];
  /** Restored entries that got a new name, as their document title must follow. */
  renamedEntryIDs: string[];
}
interface AppliedRestore extends RestoredTrash {
  schemaMigrations: EffectiveSchemaChangePlan[];
}

const getLastRank = async (
  database: Database,
  workspaceID: string,
  kind: TrashItem["kind"],
  parentID: string | null
): Promise<string | undefined> => {
  const [last] =
    kind === "entry"
      ? await database
          .select({ rank: entries.rank })
          .from(entries)
          .where(
            and(
              eq(entries.workspaceID, workspaceID),
              parentID ? eq(entries.collectionID, parentID) : isNull(entries.collectionID),
              isNull(entries.deletedAt)
            )
          )
          .orderBy(desc(entries.rank))
          .limit(1)
      : await database
          .select({ rank: collections.rank })
          .from(collections)
          .where(
            and(
              eq(collections.workspaceID, workspaceID),
              eq(collections.parentID, parentID!),
              isNull(collections.deletedAt)
            )
          )
          .orderBy(desc(collections.rank))
          .limit(1);

  return last?.rank;
};
/** The old parent while it's live or restored with the item, else the fallback. */
const getRestoreParentID = (trash: Trash, item: TrashItem, restoredCollectionIDs: Set<string>) => {
  const live =
    item.containerID !== null &&
    (trash.isLiveCollection(item.containerID) || restoredCollectionIDs.has(item.containerID));

  return live ? item.containerID : trash.getFallbackParentID(item);
};
/** Back to the old parent, or to the fallback when it's gone; a taken name gets a number. */
const restoreRoot = async (
  database: Database,
  workspaceID: string,
  trash: Trash,
  item: TrashItem,
  restoredCollectionIDs: Set<string>
): Promise<boolean> => {
  const parentID = getRestoreParentID(trash, item, restoredCollectionIDs);
  const name = await getAvailableContentName(database, workspaceID, {
    kind: item.kind,
    id: item.id,
    parentID,
    name: item.name
  });
  const rank = rankBetweenNeighbors(await getLastRank(database, workspaceID, item.kind, parentID));
  const now = new Date();

  if (item.kind === "entry") {
    await database
      .update(entries)
      .set({ collectionID: parentID, name, rank, deletedAt: null, updatedAt: now })
      .where(and(eq(entries.workspaceID, workspaceID), eq(entries.id, item.id)));
  } else {
    await database
      .update(collections)
      .set({ parentID, name, rank, deletedAt: null, updatedAt: now })
      .where(and(eq(collections.workspaceID, workspaceID), eq(collections.id, item.id)));
  }

  return name !== item.name;
};

const applyRestore = withAuthorization<RestoreTrashInput, Trash, AppliedRestore>(
  {
    actions: ({ input, resolved }) => {
      const items = getTrashItems(resolved, input.ids);
      const restoredCollectionIDs = new Set(
        getIDsOfKind(
          items.flatMap((item) => resolved.getSubtree(item.id)),
          "collection"
        )
      );
      // The item must be removable where it was, and creatable where it goes, e.g. the root.
      const targets = items.map((item) => {
        const parentID = getRestoreParentID(resolved, item, restoredCollectionIDs);

        return { item, parentID: parentID === resolved.rootID ? null : parentID };
      });

      return {
        collections: targets.flatMap(({ item, parentID }) => {
          return item.kind === "collection"
            ? [
                { action: "collection:delete" as const, collectionID: item.id },
                { action: "collection:create-child" as const, collectionID: parentID }
              ]
            : [];
        }),
        entries: targets.flatMap(({ item, parentID }) => {
          return item.kind === "entry"
            ? [
                { action: "entry:delete" as const, collectionID: item.containerID },
                { action: "entry:create" as const, collectionID: parentID }
              ]
            : [];
        })
      };
    },
    includeDeleted: true,
    resolve: ({ database, workspaceID }) => loadTrash(database, workspaceID),
    transaction: "locked-workspace"
  },
  async ({ auth, database, input, resolved, workspaceID }) => {
    // Newest deletes first, so an item deleted before its parent goes back inside it.
    const roots = getTrashRoots(resolved, input.ids.map(toUUID)).sort(
      (a, b) => b.deletedAt.getTime() - a.deletedAt.getTime()
    );
    const restored = roots.flatMap((root) => resolved.getSubtree(root.id));
    const collectionIDs = getIDsOfKind(restored, "collection");
    const entryIDs = getIDsOfKind(restored, "entry");
    const restoredCollectionIDs = new Set<string>();
    const renamedEntryIDs: string[] = [];
    const initiatedBy = auth.session?.memberID ? toUUID(auth.session.memberID) : null;
    const webhooks = await createStructureWebhookRecorder({
      retentionPolicy: webhookRetentionPolicy,
      database,
      workspaceID,
      collectionIDs,
      entryIDs
    });

    for (const root of roots) {
      const renamed = await restoreRoot(
        database,
        workspaceID,
        resolved,
        root,
        restoredCollectionIDs
      );
      // The root is already restored; its contents only lose the deleted mark.
      const subtree = resolved.getSubtree(root.id).slice(1);
      const subtreeCollectionIDs = getIDsOfKind(subtree, "collection");
      const subtreeEntryIDs = getIDsOfKind(subtree, "entry");

      if (renamed && root.kind === "entry") renamedEntryIDs.push(toEntryID(root.id));

      if (subtreeCollectionIDs.length) {
        await database
          .update(collections)
          .set({ deletedAt: null, updatedAt: new Date() })
          .where(
            and(
              eq(collections.workspaceID, workspaceID),
              inArray(collections.id, subtreeCollectionIDs)
            )
          );
      }

      if (subtreeEntryIDs.length) {
        await database
          .update(entries)
          .set({ deletedAt: null, updatedAt: new Date() })
          .where(and(eq(entries.workspaceID, workspaceID), inArray(entries.id, subtreeEntryIDs)));
      }

      if (root.kind === "collection") restoredCollectionIDs.add(root.id);
      for (const id of subtreeCollectionIDs) restoredCollectionIDs.add(id);
    }

    // Collections take their current inherited schema; entries then follow their collection.
    const collectionSchemas = await createEffectiveSchemaChange({
      database,
      initiatedBy,
      rootCollectionIDs: getIDsOfKind(roots, "collection"),
      schemaID: null,
      schemaVersionID: null,
      workspaceID
    });
    const migratedCollectionIDs = new Set(collectionSchemas.affectedCollectionIDs);
    const restoredEntries = entryIDs.length
      ? await database
          .select({
            id: entries.id,
            name: entries.name,
            rank: entries.rank,
            collectionID: entries.collectionID
          })
          .from(entries)
          .where(and(eq(entries.workspaceID, workspaceID), inArray(entries.id, entryIDs)))
      : [];
    const entrySchemas = await alignEntrySchemas({
      database,
      workspaceID,
      initiatedBy,
      entryIDs: restoredEntries.flatMap(({ id, collectionID }) => {
        return collectionID && migratedCollectionIDs.has(collectionID) ? [] : [id];
      })
    });
    const isMigrated = Boolean(collectionSchemas.migrationID || entrySchemas.migrationID);

    if (isMigrated && !input.confirmedDataLoss) {
      throw new ORPCError("PRECONDITION_FAILED", {
        message: "Schema migrations require explicit data-loss confirmation",
        data: {
          hints: [
            "Review the affected content first. Set confirmedDataLoss to true only after accepting the possible data loss."
          ]
        }
      });
    }

    await webhooks.record();

    const tree = collectionIDs.length
      ? await loadCollectionTree(workspaceID, false, database)
      : { rows: [], collections: [] };
    const collectionsByID = new Map(tree.collections.map((item) => [item.id, item]));
    const rootCollection = collectionsByID.get(toCollectionID(resolved.rootID));

    return {
      // Parents first, so clients add them before their children.
      collections: collectionIDs.flatMap((id) => {
        const collection = collectionsByID.get(toCollectionID(id));

        if (!collection) return [];

        const parentID = collection.ancestors[collection.ancestors.length - 1] || null;
        const parent = parentID ? collectionsByID.get(parentID) : rootCollection;

        return [
          {
            collection,
            parentID,
            index: Math.max(parent?.descendants.indexOf(collection.id) ?? 0, 0)
          }
        ];
      }),
      entries: restoredEntries.map((entry) => {
        const inCollection = entry.collectionID && entry.collectionID !== resolved.rootID;

        return {
          id: toEntryID(entry.id),
          name: entry.name,
          order: entry.rank,
          ...(inCollection && { collectionID: toCollectionID(entry.collectionID!) })
        };
      }),
      items: roots.map(({ kind, deletedAt }) => ({ kind, deletedAt })),
      renamedEntryIDs,
      schemaMigrations: [collectionSchemas, entrySchemas]
    };
  }
);
const restoreTrash = async (
  input: RestoreTrashInput & AuthorizedServiceInput
): Promise<RestoredTrash> => {
  const { schemaMigrations, ...restored } = await applyRestore(input);
  const entryIDs = restored.entries.map(({ id }) => id);

  for (const plan of schemaMigrations) {
    await submitSchemaMigration({
      ...plan,
      prepareAffectedContent: () => {
        return prepareSchemaMigrationConnections(plan.affectedCollectionIDs, entryIDs);
      },
      workspaceID: input.auth.workspaceID
    });
  }

  return restored;
};

export { restoreTrash };
