import { trackEvent } from "#backend/lib/analytics";
import { getTrashEventProperties } from "#backend/lib/content";
import { getUserAuthorization } from "#backend/lib/policy";
import { updateDocumentTitle } from "#backend/collaboration";
import { emitCollectionEvent, emitEntryEvent } from "#backend/events";
import { enqueueCurrentEntrySync, enqueuePublishedEntrySync } from "#backend/lib/queue";
import { authorized } from "#backend/lib/transport/middleware/authorized";
import { Trash } from "#backend/services/trash";
import { api } from "./implement";

const handlers = api.trash.use(authorized);
const trashRouter = api.trash.router({
  list: handlers.list.handler(async ({ context }) => {
    return { data: (await Trash.list({ auth: context.auth })).items };
  }),
  getEntry: handlers.getEntry.handler(async ({ context, input }) => {
    return Trash.getEntry({ auth: context.auth, id: input.id });
  }),
  restore: handlers.restore.handler(async ({ context, input }) => {
    const { workspaceID } = context.auth;
    const memberID = getUserAuthorization(context.auth)?.memberID;
    const restored = await Trash.restore({ auth: context.auth, ids: input.ids });
    const entryIDs = restored.entries.map(({ id }) => id);

    for (const collection of restored.collections) {
      emitCollectionEvent(workspaceID, {
        action: "collection:restore",
        memberID,
        data: collection
      });
    }

    for (const entry of restored.entries) {
      emitEntryEvent(workspaceID, { action: "entry:restore", memberID, data: entry });
    }

    for (const entry of restored.entries.filter(({ id }) =>
      restored.renamedEntryIDs.includes(id)
    )) {
      await updateDocumentTitle(entry.id, entry.name, workspaceID, memberID);
    }

    await Promise.all([
      enqueueCurrentEntrySync({ workspaceID, entryIDs }),
      enqueuePublishedEntrySync({ workspaceID, entryIDs })
    ]);

    for (const item of restored.items) {
      trackEvent("item_restored", context.auth, getTrashEventProperties(item));
    }
  }),
  delete: handlers.delete.handler(async ({ context, input }) => {
    const { workspaceID } = context.auth;
    const memberID = getUserAuthorization(context.auth)?.memberID;
    const { items } = await Trash.delete({ auth: context.auth, ids: input.ids });
    const entryIDs = input.ids.filter((id) => id.startsWith("ent_"));
    const collectionIDs = input.ids.filter((id) => id.startsWith("coll_"));

    // Other tabs refresh their trash; the items are already gone from their content.
    if (entryIDs.length) {
      emitEntryEvent(workspaceID, { action: "entry:delete", memberID, data: { ids: entryIDs } });
    }

    if (collectionIDs.length) {
      emitCollectionEvent(workspaceID, {
        action: "collection:delete",
        memberID,
        data: { ids: collectionIDs }
      });
    }

    for (const item of items) {
      trackEvent("item_deleted_permanently", context.auth, getTrashEventProperties(item));
    }
  })
});

export { trashRouter };
