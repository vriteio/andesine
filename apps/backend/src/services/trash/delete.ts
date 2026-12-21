import {
  getIDsOfKind,
  getTrashItems,
  getTrashRoots,
  loadTrash,
  type Trash,
  type TrashEventItem
} from "#backend/lib/content";
import { withAuthorization } from "#backend/lib/policy";
import { collections, entries, isForeignKeyViolation } from "@andesine/server/database";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, inArray, isNotNull } from "drizzle-orm";

interface DeleteTrashInput {
  ids: string[];
}

/** Removes trash items for good, with what was deleted with them; it can't be undone. */
const deleteTrash = withAuthorization<DeleteTrashInput, Trash, { items: TrashEventItem[] }>(
  {
    actions: ({ input, resolved }) => {
      const items = getTrashItems(resolved, input.ids);

      return {
        collections: items.flatMap((item) => {
          return item.kind === "collection"
            ? [{ action: "collection:delete" as const, collectionID: item.id }]
            : [];
        }),
        entries: items.flatMap((item) => {
          return item.kind === "entry"
            ? [{ action: "entry:delete" as const, collectionID: item.containerID }]
            : [];
        })
      };
    },
    includeDeleted: true,
    resolve: ({ database, workspaceID }) => loadTrash(database, workspaceID),
    transaction: "locked-workspace"
  },
  async ({ database, input, resolved, workspaceID }) => {
    const roots = getTrashRoots(resolved, input.ids.map(toUUID));
    const collectionIDs = getIDsOfKind(roots, "collection");
    const entryIDs = getIDsOfKind(roots, "entry");
    const removed = roots.flatMap((root) => resolved.getSubtree(root.id));
    const removedIDs = new Set(removed.map(({ id }) => id));
    const removedCollectionIDs = new Set(getIDsOfKind(removed, "collection"));
    // Earlier-trashed children are their own items; the cascade mustn't take them, so they move to their fallback.
    const kept = resolved.items.filter((item) => {
      const inRemoved = item.containerID !== null && removedCollectionIDs.has(item.containerID);

      return inRemoved && !removedIDs.has(item.id);
    });

    for (const item of kept) {
      const parentID = resolved.getFallbackParentID(item);

      if (item.kind === "entry") {
        await database
          .update(entries)
          .set({ collectionID: parentID })
          .where(and(eq(entries.workspaceID, workspaceID), eq(entries.id, item.id)));
      } else {
        await database
          .update(collections)
          .set({ parentID })
          .where(and(eq(collections.workspaceID, workspaceID), eq(collections.id, item.id)));
      }
    }

    try {
      // Children, and entries in deleted collections, go with their collection by cascade.
      if (entryIDs.length) {
        await database
          .delete(entries)
          .where(
            and(
              eq(entries.workspaceID, workspaceID),
              inArray(entries.id, entryIDs),
              isNotNull(entries.deletedAt)
            )
          );
      }

      if (collectionIDs.length) {
        await database
          .delete(collections)
          .where(
            and(
              eq(collections.workspaceID, workspaceID),
              inArray(collections.id, collectionIDs),
              isNotNull(collections.deletedAt)
            )
          );
      }
    } catch (error) {
      if (!isForeignKeyViolation(error)) throw error;

      throw new ORPCError("CONFLICT", {
        message: "Some items are still in a published version and can't be deleted permanently yet",
        data: {
          hints: [
            "Publish the change that removes them, then retry. Older published versions expire on their own."
          ]
        }
      });
    }

    return { items: roots.map(({ kind, deletedAt }) => ({ kind, deletedAt })) };
  }
);

export { deleteTrash };
