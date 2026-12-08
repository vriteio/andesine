import {
  canApplyPublishingRevertPlan,
  createPublishingRevertPlan,
  loadPublishingChangeSet,
  resolvePublishingSnapshot,
  type PublishingChangeSet,
  type PublishingChangeStatus,
  type PublishingRevertSelection
} from "#backend/lib/publishing";
import { type AuthorizedCollectionTree, withAuthorization } from "#backend/lib/policy";
import { loadTreeContentPaths, resolveCollectionTarget } from "#backend/lib/content";
import { loadPublishingTree } from "#backend/lib/publishing/tree";
import { type DatabaseTransaction, publishingSnapshotCollections } from "@andesine/server/database";
import { eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import {
  toCollectionID,
  toEntryID,
  toSnapshotID,
  toVersionID
} from "@andesine/contracts/primitives";

interface ChannelContentEntry {
  canPublish: boolean;
  canRevert: boolean;
  canUnpublish: boolean;
  collectionID: string | null;
  deleted: boolean;
  entryID: string;
  name: string;
  publishedAt: string | null;
  rank: string;
  status: ChannelContentStatus;
  treeCollectionID: string | null;
  versionID: string | null;
}
interface ChannelContentCollection {
  canPublish: boolean;
  canRevert: boolean;
  canUnpublish: boolean;
  collectionID: string;
  deleted: boolean;
  name: string;
  parentID: string | null;
  rank: string;
  status: ChannelContentStatus;
}
interface GetChannelContentInput {
  channel: string;
  collectionID?: string;
  collectionPath?: string;
  collectionSlugPath?: string;
}
interface GetChannelContentResult {
  channel: string;
  collections: ChannelContentCollection[];
  entries: ChannelContentEntry[];
  snapshotID: string;
}
interface RootCandidate {
  id: string;
  parentID: string | null;
}

type ChannelContentStatus = PublishingChangeStatus;

const canRevertSelection = (
  authorization: AuthorizedCollectionTree,
  changeSet: PublishingChangeSet,
  selection: PublishingRevertSelection
): boolean => {
  try {
    const plan = createPublishingRevertPlan(changeSet, selection, authorization);

    return canApplyPublishingRevertPlan(authorization, plan);
  } catch {
    return false;
  }
};

const findRoot = <T extends RootCandidate>(
  collections: T[],
  targetID: string,
  isRoot: (collection: T) => boolean,
  topmost: boolean
): string | undefined => {
  const collectionsByID = new Map(collections.map((collection) => [collection.id, collection]));

  let rootID: string | undefined;
  let current = collectionsByID.get(targetID);

  while (current) {
    if (isRoot(current)) rootID = current.id;
    if (rootID && !topmost) return rootID;

    current = current.parentID ? collectionsByID.get(current.parentID) : undefined;
  }

  return rootID;
};
/** The collection if a root, else its topmost publishing ancestor, else its snapshot root. */
const findPublishingRoot = async (
  database: DatabaseTransaction,
  workspaceID: string,
  channel: string,
  targetID: string
): Promise<string> => {
  const [tree, snapshot] = await Promise.all([
    loadPublishingTree(database, workspaceID),
    resolvePublishingSnapshot(database, workspaceID, { channelCode: channel })
  ]);
  const snapshotCollections = await database
    .select({
      id: publishingSnapshotCollections.collectionID,
      parentID: publishingSnapshotCollections.parentID,
      publishedRoot: publishingSnapshotCollections.publishedRoot
    })
    .from(publishingSnapshotCollections)
    .where(eq(publishingSnapshotCollections.snapshotID, snapshot.id));
  const isPublishedRoot = snapshotCollections.some(({ id, publishedRoot }) => {
    return id === targetID && publishedRoot;
  });

  if (isPublishedRoot) return targetID;

  return (
    findRoot(tree.collections, targetID, ({ publishingEnabled }) => publishingEnabled, true) ??
    findRoot(snapshotCollections, targetID, ({ publishedRoot }) => publishedRoot, false) ??
    targetID
  );
};
const getChannelContent = withAuthorization<
  GetChannelContentInput,
  undefined,
  GetChannelContentResult
>(
  {
    includeDeleted: true,
    permissions: { session: true, key: ["read:publishing"] },
    transaction: "atomic",
    tree: true
  },
  async ({ authorization, database, input, workspaceID }) => {
    const usesPath = input.collectionPath !== undefined || input.collectionSlugPath !== undefined;
    const targetID = await resolveCollectionTarget(
      database,
      workspaceID,
      input,
      usesPath ? await loadTreeContentPaths(database, workspaceID, authorization) : undefined
    );

    // One error for missing and hidden collections, so paths can't probe hidden names.
    if (!targetID || !authorization.canAccessCollection(targetID)) {
      throw new ORPCError("NOT_FOUND", { message: "Collection not found" });
    }

    const changeSet = await loadPublishingChangeSet(database, workspaceID, {
      channel: input.channel,
      collectionID: toCollectionID(
        await findPublishingRoot(database, workspaceID, input.channel, targetID)
      )
    });
    // Hidden collections aren't named by ID either.
    const toVisibleCollectionID = (id: string | null | undefined) => {
      return id && authorization.canAccessCollection(id) ? toCollectionID(id) : null;
    };
    const channelCollections: ChannelContentCollection[] = [];
    const channelEntries: ChannelContentEntry[] = [];

    for (const collection of changeSet.collections) {
      const { accepted, id, working } = collection;

      if (!authorization.canEntry(id, "publishing:read")) continue;

      channelCollections.push({
        canPublish:
          collection.workingInScope && authorization.canCollection(id, "publishing:publish-tree"),
        canRevert:
          !authorization.guest &&
          collection.status !== "published" &&
          canRevertSelection(authorization, changeSet, { collectionIDs: [id] }),
        canUnpublish:
          collection.acceptedInScope &&
          authorization.canCollection(id, "publishing:unpublish-tree"),
        collectionID: toCollectionID(id),
        deleted: Boolean(working?.deletedAt),
        name: collection.workingInScope ? working!.name : accepted!.name,
        parentID: toVisibleCollectionID(collection.treeParentID),
        rank: collection.workingInScope ? working!.rank : accepted!.rank,
        status: collection.status
      });
    }

    for (const entry of changeSet.entries) {
      const { accepted, working } = entry;

      if (!authorization.canEntry(working.collectionID, "publishing:read")) continue;

      channelEntries.push({
        canPublish:
          entry.workingInScope &&
          authorization.canEntry(working.collectionID, "publishing:publish"),
        canRevert:
          !authorization.guest &&
          entry.status !== "published" &&
          canRevertSelection(authorization, changeSet, { entryIDs: [entry.id] }),
        canUnpublish:
          entry.acceptedInScope &&
          authorization.canEntry(working.collectionID, "publishing:unpublish"),
        collectionID: working.collectionID ? toCollectionID(working.collectionID) : null,
        deleted: Boolean(working.deletedAt),
        entryID: toEntryID(entry.id),
        name:
          entry.acceptedInScope && !entry.workingInScope
            ? accepted!.entryName || working.name
            : working.name,
        publishedAt: accepted?.publishedAt.toISOString() || null,
        rank: entry.workingInScope ? working.rank : accepted!.rank,
        status: entry.status,
        treeCollectionID: toVisibleCollectionID(
          entry.workingInScope ? working.collectionID : accepted?.collectionID
        ),
        versionID: accepted?.versionID ? toVersionID(accepted.versionID) : null
      });
    }

    return {
      channel: changeSet.channel,
      collections: channelCollections,
      entries: channelEntries,
      snapshotID: toSnapshotID(changeSet.snapshotID)
    };
  }
);

export { getChannelContent };
export type {
  ChannelContentCollection,
  ChannelContentEntry,
  ChannelContentStatus,
  GetChannelContentResult
};
