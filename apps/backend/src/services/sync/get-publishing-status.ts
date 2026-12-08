import { entries } from "@andesine/server/database";
import {
  getPublishingStatusSnapshot,
  type PublishedEntryRoot,
  type PublishedCollectionRoot
} from "#backend/lib/publishing";
import { withAuthorization } from "#backend/lib/policy";
import { toCollectionID, toEntryID, toUUID } from "@andesine/contracts/primitives";
import { and, eq, inArray } from "drizzle-orm";

interface GetPublishingStatusInput {
  channel: string;
}

const getPublishingStatus = withAuthorization<
  GetPublishingStatusInput,
  undefined,
  {
    channel: string;
    neverPublishedCollectionIDs: string[];
    neverPublishedEntryIDs: string[];
    publishedEntryRoots: PublishedEntryRoot[];
    publishedCollectionRoots: PublishedCollectionRoot[];
    unpublishedCollectionIDs: string[];
    unpublishedEntryIDs: string[];
  }
>({ includeDeleted: true, tree: true }, async ({ authorization, database, input, workspaceID }) => {
  const snapshot = await getPublishingStatusSnapshot({
    workspaceID,
    channel: input.channel
  });
  const unpublishedEntryIDs = snapshot.entries
    .filter(({ hasUnpublishedChanges }) => hasUnpublishedChanges)
    .map(({ entryID }) => entryID);
  const neverPublishedEntryIDs = new Set(
    snapshot.entries
      .filter(({ hasUnpublishedChanges, versionID }) => hasUnpublishedChanges && !versionID)
      .map(({ entryID }) => entryID)
  );
  const statusEntryIDs = [
    ...new Set([
      ...unpublishedEntryIDs,
      ...snapshot.publishedEntryRoots.map(({ entryID }) => entryID)
    ])
  ];
  const rows = statusEntryIDs.length
    ? await database
        .select({ collectionID: entries.collectionID, id: entries.id })
        .from(entries)
        .where(
          and(eq(entries.workspaceID, workspaceID), inArray(entries.id, statusEntryIDs.map(toUUID)))
        )
    : [];
  const entryCollectionIDs = new Map(
    rows.map(({ collectionID, id }) => {
      return [toEntryID(id), collectionID ? toCollectionID(collectionID) : null];
    })
  );
  const readableEntryIDs = new Set(
    rows
      .filter(({ collectionID }) => authorization.canEntry(collectionID, "publishing:read"))
      .map(({ id }) => toEntryID(id))
  );

  return {
    channel: snapshot.channel,
    neverPublishedCollectionIDs: snapshot.collections
      .filter(({ collectionID, hasUnpublishedChanges, published }) => {
        return (
          hasUnpublishedChanges && !published && authorization.canAccessCollection(collectionID)
        );
      })
      .map(({ collectionID }) => collectionID),
    neverPublishedEntryIDs: rows
      .filter(({ collectionID, id }) => {
        return (
          neverPublishedEntryIDs.has(toEntryID(id)) &&
          authorization.canEntry(collectionID, "publishing:read")
        );
      })
      .map(({ id }) => toEntryID(id)),
    // A hidden root becomes the visible collection; channel content finds the root from it.
    publishedEntryRoots: snapshot.publishedEntryRoots
      .filter(({ entryID }) => readableEntryIDs.has(entryID))
      .flatMap((root) => {
        const collectionID = entryCollectionIDs.get(root.entryID);

        if (authorization.canAccessCollection(root.collectionID)) return [root];

        const name = authorization.collections.find(({ id }) => id === collectionID)?.name;

        // The visible collection's name too, so the hidden root's isn't sent either.
        return collectionID && name !== undefined ? [{ ...root, collectionID, name }] : [];
      }),
    publishedCollectionRoots: snapshot.publishedCollectionRoots
      .filter(({ collectionID }) => authorization.canAccessCollection(collectionID))
      .map((root) => {
        return authorization.canAccessCollection(root.publishingCollectionID)
          ? root
          : { ...root, publishingCollectionID: root.collectionID };
      }),
    unpublishedCollectionIDs: snapshot.collections
      .filter(({ collectionID, hasUnpublishedChanges }) => {
        return hasUnpublishedChanges && authorization.canAccessCollection(collectionID);
      })
      .map(({ collectionID }) => collectionID),
    unpublishedEntryIDs: unpublishedEntryIDs.filter((entryID) => readableEntryIDs.has(entryID))
  };
});

export { getPublishingStatus };
