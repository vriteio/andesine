import { getUserAuthorization } from "#backend/lib/policy";
import {
  emitCollectionEvent,
  emitEntryEvent,
  emitGroupEvent,
  emitPublishingEntryUpdates,
  emitPublishingEvent
} from "#backend/events";
import { toSchemaMigrationID } from "@andesine/contracts/primitives";
import {
  enqueueCurrentCollectionSync,
  enqueueCurrentEntrySync,
  enqueuePublishedCollectionSync,
  enqueuePublishedEntrySync
} from "#backend/lib/queue";
import { authorized } from "#backend/lib/transport/middleware/authorized";
import { Collections } from "#backend/services/collections";
import { api } from "./implement";
import { trackEvent } from "#backend/lib/analytics";

const handlers = api.collections;
const authorizedHandlers = handlers.use(authorized);
const collectionsRouter = handlers.router({
  listAccess: authorizedHandlers.listAccess.handler(({ context, input }) => {
    return Collections.listAccess({ auth: context.auth, collectionID: input.id });
  }),
  setAccess: authorizedHandlers.setAccess.handler(async ({ context, input }) => {
    const { affectedUserIDs } = await Collections.setAccess({
      auth: context.auth,
      collectionID: input.id,
      groups: input.groups,
      members: input.members
    });

    emitGroupEvent(context.auth.workspaceID, {
      action: "restricted-assignments:update",
      affectedUserIDs,
      memberID: getUserAuthorization(context.auth)?.memberID,
      data: { collectionID: input.id }
    });
  }),
  create: authorizedHandlers.create.handler(async ({ context, input }) => {
    const newCollection = await Collections.create({
      ...input,
      auth: context.auth
    });

    emitCollectionEvent(context.auth.workspaceID, {
      action: "collection:create",
      memberID: getUserAuthorization(context.auth)?.memberID,
      data: newCollection
    });
    trackEvent("collection_created", context.auth);

    return newCollection;
  }),
  bulkDelete: authorizedHandlers.bulkDelete.handler(async ({ context, input }) => {
    const deleted = await Collections.delete({
      auth: context.auth,
      ids: input.ids
    });

    emitCollectionEvent(context.auth.workspaceID, {
      action: "collection:delete",
      data: { ids: deleted.collectionIDs },
      memberID: getUserAuthorization(context.auth)?.memberID
    });

    for (const collectionID of deleted.collectionIDs) {
      emitPublishingEvent(context.auth.workspaceID, {
        action: "publishing:collection-update",
        data: { id: collectionID, enabled: false },
        memberID: getUserAuthorization(context.auth)?.memberID
      });
    }

    if (deleted.entryIDs.length > 0) {
      emitEntryEvent(context.auth.workspaceID, {
        action: "entry:delete",
        data: { ids: deleted.entryIDs },
        memberID: getUserAuthorization(context.auth)?.memberID
      });
      await Promise.all([
        enqueueCurrentEntrySync({
          workspaceID: context.auth.workspaceID,
          entryIDs: deleted.entryIDs
        }),
        enqueuePublishedEntrySync({
          workspaceID: context.auth.workspaceID,
          entryIDs: deleted.entryIDs
        })
      ]);
    }
  }),
  delete: authorizedHandlers.delete.handler(async ({ context, input }) => {
    const deleted = await Collections.delete({
      auth: context.auth,
      ids: [input.id]
    });

    emitCollectionEvent(context.auth.workspaceID, {
      action: "collection:delete",
      data: { ids: deleted.collectionIDs },
      memberID: getUserAuthorization(context.auth)?.memberID
    });

    for (const collectionID of deleted.collectionIDs) {
      emitPublishingEvent(context.auth.workspaceID, {
        action: "publishing:collection-update",
        data: { id: collectionID, enabled: false },
        memberID: getUserAuthorization(context.auth)?.memberID
      });
    }

    if (deleted.entryIDs.length > 0) {
      emitEntryEvent(context.auth.workspaceID, {
        action: "entry:delete",
        data: { ids: deleted.entryIDs },
        memberID: getUserAuthorization(context.auth)?.memberID
      });
      await Promise.all([
        enqueueCurrentEntrySync({
          workspaceID: context.auth.workspaceID,
          entryIDs: deleted.entryIDs
        }),
        enqueuePublishedEntrySync({
          workspaceID: context.auth.workspaceID,
          entryIDs: deleted.entryIDs
        })
      ]);
    }
  }),
  update: authorizedHandlers.update.handler(async ({ context, input }) => {
    await Collections.update({
      auth: context.auth,
      id: input.id,
      name: input.name,
      expectedName: input.expectedName
    });

    emitCollectionEvent(context.auth.workspaceID, {
      action: "collection:update",
      data: { id: input.id, name: input.name },
      memberID: getUserAuthorization(context.auth)?.memberID
    });

    if (input.name !== undefined) {
      await Promise.all([
        enqueueCurrentCollectionSync({
          workspaceID: context.auth.workspaceID,
          collectionID: input.id
        }),
        enqueuePublishedCollectionSync({
          workspaceID: context.auth.workspaceID,
          collectionID: input.id
        })
      ]);
    }
  }),
  setRestricted: authorizedHandlers.setRestricted.handler(async ({ context, input }) => {
    const { affectedUserIDs } = await Collections.setRestricted({
      auth: context.auth,
      id: input.id,
      restricted: input.restricted
    });

    // Its member and group grants were removed.
    if (affectedUserIDs.length > 0) {
      emitGroupEvent(context.auth.workspaceID, {
        action: "restricted-assignments:update",
        affectedUserIDs,
        memberID: getUserAuthorization(context.auth)?.memberID,
        data: { collectionID: input.id }
      });
    }

    emitCollectionEvent(context.auth.workspaceID, {
      action: "collection:update",
      data: { id: input.id, restricted: input.restricted },
      memberID: getUserAuthorization(context.auth)?.memberID
    });
    await enqueueCurrentCollectionSync({
      workspaceID: context.auth.workspaceID,
      collectionID: input.id
    });
  }),
  move: authorizedHandlers.move.handler(async ({ context, input }) => {
    const result = await Collections.move({
      auth: context.auth,
      id: input.id,
      newParentID: input.newParentID,
      newParentPath: input.newParentPath,
      newParentSlugPath: input.newParentSlugPath,
      expectedParentID: input.expectedParentID,
      index: input.index,
      confirmedDataLoss: input.confirmedDataLoss
    });

    emitCollectionEvent(context.auth.workspaceID, {
      action: "collection:move",
      data: {
        id: input.id,
        newParentID: result.newParentID,
        index: result.index,
        restrictedBoundaryChanged: result.restrictedBoundaryChanged,
        parentChanged: result.parentChanged
      },
      memberID: getUserAuthorization(context.auth)?.memberID
    });

    const targetsParent = [input.newParentID, input.newParentPath, input.newParentSlugPath].some(
      (value) => value !== undefined
    );

    if (targetsParent) {
      await Promise.all([
        enqueueCurrentCollectionSync({
          workspaceID: context.auth.workspaceID,
          collectionID: input.id
        }),
        enqueuePublishedCollectionSync({
          workspaceID: context.auth.workspaceID,
          collectionID: input.id
        })
      ]);
    }

    if (result.publishingEntries.length > 0) {
      emitPublishingEntryUpdates({
        workspaceID: context.auth.workspaceID,
        entries: result.publishingEntries,
        memberID: getUserAuthorization(context.auth)?.memberID
      });
    }

    return {
      migrationID: result.schemaMigration.migrationID
        ? toSchemaMigrationID(result.schemaMigration.migrationID)
        : null,
      totalEntries: result.schemaMigration.totalEntries
    };
  }),
  get: authorizedHandlers.get.handler(({ context, input }) => {
    return Collections.get({
      auth: context.auth,
      collectionID: input.collectionID,
      collectionSlugPath: input.collectionSlugPath,
      collectionPath: input.collectionPath
    });
  }),
  list: authorizedHandlers.list.handler(async ({ context, input }) => {
    const { collections, nextCursor } = await Collections.list({
      auth: context.auth,
      collectionID: input.collectionID,
      collectionSlugPath: input.collectionSlugPath,
      collectionPath: input.collectionPath,
      cursor: input.cursor,
      limit: input.limit,
      includeHidden: input.includeHidden
    });

    return {
      data: collections,
      pagination: {
        nextCursor,
        hasMore: nextCursor !== null
      }
    };
  })
});

export { collectionsRouter };
