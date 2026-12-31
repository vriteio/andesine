import { collections, entries, memberships } from "@andesine/server/database";
import { loadCollectionTree } from "@andesine/server/data";
import { createStructureWebhookRecorder } from "@andesine/server/webhooks/recording";
import { webhookRetentionPolicy } from "#backend/lib/webhooks/policy";
import { toCollectionID, toEntryID, toUUID } from "@andesine/contracts/primitives";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { withAuthorization } from "#backend/lib/policy";
import { assertNotBuiltInCollection, createHiddenScope } from "#backend/lib/content";

interface DeletedContent {
  collectionIDs: string[];
  entryIDs: string[];
}

interface DeleteCollectionsInput {
  ids: string[];
}

const deleteCollections = withAuthorization<DeleteCollectionsInput, undefined, DeletedContent>(
  {
    actions: ({ input }) => ({
      collections: input.ids.map((collectionID) => ({
        action: "collection:delete",
        collectionID
      }))
    }),
    transaction: "locked-workspace"
  },
  async ({ database, input, workspaceID }) => {
    if (input.ids.length === 0) return { collectionIDs: [], entryIDs: [] };
    const ids = input.ids.map(toUUID);
    const [root] = await database
      .select({ id: collections.id })
      .from(collections)
      .where(
        and(
          eq(collections.workspaceID, workspaceID),
          isNull(collections.parentID),
          isNull(collections.deletedAt)
        )
      );

    if (root && ids.includes(root.id)) {
      throw new ORPCError("NOT_FOUND");
    }

    const collectionTree = await loadCollectionTree(workspaceID, true, database);
    const hiddenScope = createHiddenScope(collectionTree.rows);

    for (const id of ids) assertNotBuiltInCollection(hiddenScope, id, "deleted");

    const idList = sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `
    );

    const webhooks = await createStructureWebhookRecorder({
      retentionPolicy: webhookRetentionPolicy,
      database,
      workspaceID,
      collectionIDs: ids,
      includeDescendants: true,
      collectionTree
    });
    // One time for the subtree, so restoring it brings back only what this delete removed.
    const deletedAt = new Date();
    const deletedCollections = await database.execute<{ id: string }>(sql`
      with recursive subtree as (
        select id
        from ${collections}
        where workspace_id = ${workspaceID}::uuid
          and id in (${idList})
          and deleted_at is null
        union all
        select child.id
        from ${collections} child
        inner join subtree parent on child.parent_id = parent.id
        where child.workspace_id = ${workspaceID}::uuid
          and child.deleted_at is null
      )
      update ${collections}
      set deleted_at = ${deletedAt}, updated_at = ${deletedAt}
      where workspace_id = ${workspaceID}::uuid
        and deleted_at is null
        and id in (select id from subtree)
      returning id
    `);
    const collectionIDs = deletedCollections.rows.map((row) => row.id);

    if (collectionIDs.length === 0) return { collectionIDs: [], entryIDs: [] };

    const deletedEntries = await database
      .update(entries)
      .set({ deletedAt, updatedAt: deletedAt })
      .where(
        and(
          eq(entries.workspaceID, workspaceID),
          inArray(entries.collectionID, collectionIDs),
          isNull(entries.deletedAt)
        )
      )
      .returning({ id: entries.id });

    if (deletedEntries.length > 0) {
      await database
        .update(memberships)
        .set({ currentEntryID: null, updatedAt: new Date() })
        .where(
          and(
            eq(memberships.workspaceID, workspaceID),
            inArray(
              memberships.currentEntryID,
              deletedEntries.map(({ id }) => id)
            )
          )
        );
    }

    await webhooks.record();

    return {
      collectionIDs: collectionIDs.map(toCollectionID),
      entryIDs: deletedEntries.map(({ id }) => toEntryID(id))
    };
  }
);

export { deleteCollections };
