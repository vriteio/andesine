import { collections } from "@andesine/server/database";
import {
  getUserAuthorization,
  filterAuthorizedEntryIDs,
  withAuthorization
} from "#backend/lib/policy";
import { assertPublishingSnapshot } from "#backend/lib/publishing/precondition";
import {
  assertEntrySnapshotsSynced,
  getSubtreeEntryIDs,
  isCollectionPublishingEnabled,
  loadAuthorizedSnapshotRemovalEntries,
  loadPublishingTree,
  publishEntries,
  resolveCollectionSnapshotChanges,
  type CommitPublishingSnapshotResult,
  type PublishingEntryStatus,
  syncEntrySnapshots
} from "#backend/lib/publishing";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { type VersionSummary } from "@andesine/contracts/versions";
import { and, eq, inArray, isNull } from "drizzle-orm";

interface PublishCollectionInput {
  collectionIDs: string[];
  channel: string;
  expectedSnapshotID?: string;
  contributorIDs: string[];
}
interface PublishCollectionResult {
  createdVersions: VersionSummary[];
  publishingEntries: PublishingEntryStatus[];
  publishedEntries: number;
  snapshot: CommitPublishingSnapshotResult | null;
}
interface CommitPublishCollectionInput extends PublishCollectionInput {
  snapshotEntryIDs: string[];
}

const preparePublishCollection = withAuthorization<PublishCollectionInput, undefined, string[]>(
  {
    actions: ({ input }) => ({
      collections: input.collectionIDs.map((collectionID) => ({
        action: "publishing:publish-tree",
        collectionID
      }))
    }),
    tree: true
  },
  async ({ authorization, database, input, workspaceID }) => {
    const collectionIDs = [...new Set(input.collectionIDs.map(toUUID))];
    const currentCollections = await database
      .select({ id: collections.id })
      .from(collections)
      .where(
        and(
          inArray(collections.id, collectionIDs),
          eq(collections.workspaceID, workspaceID),
          isNull(collections.deletedAt)
        )
      );

    if (currentCollections.length !== collectionIDs.length) {
      throw new ORPCError("NOT_FOUND", { message: "Collection not found" });
    }

    const tree = await loadPublishingTree(database, workspaceID);

    if (collectionIDs.some((id) => !isCollectionPublishingEnabled(tree, id))) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Publishing is not enabled for this collection",
        data: {
          hints: [
            "Use publishing.setCollection to enable publishing on this collection or an ancestor before publishing it. With the MCP publish tool, set enable to true."
          ]
        }
      });
    }

    const subtreeEntryIDs = [
      ...new Set(
        (
          await Promise.all(
            collectionIDs.map((id) => getSubtreeEntryIDs(database, workspaceID, tree, id))
          )
        ).flat()
      )
    ];
    return filterAuthorizedEntryIDs({
      action: "publishing:publish",
      authorization,
      database,
      entryIDs: subtreeEntryIDs,
      workspaceID
    });
  }
);
const commitPublishCollection = withAuthorization<
  CommitPublishCollectionInput,
  undefined,
  PublishCollectionResult
>(
  {
    actions: ({ input }) => ({
      collections: input.collectionIDs.map((collectionID) => ({
        action: "publishing:publish-tree",
        collectionID
      }))
    }),
    includeDeleted: true,
    tree: true,
    transaction: "locked-workspace"
  },
  async ({ auth, authorization, authorizationScope, database, input, workspaceID }) => {
    await assertPublishingSnapshot(database, workspaceID, input.channel, input.expectedSnapshotID);

    const entryIDs = await preparePublishCollection({
      ...input,
      auth,
      skipAuthorization: authorizationScope
    });

    assertEntrySnapshotsSynced(entryIDs, input.snapshotEntryIDs);
    const snapshotOperations = await resolveCollectionSnapshotChanges(database, {
      authorization,
      workspaceID,
      channelCode: input.channel,
      collectionIDs: [...new Set(input.collectionIDs.map(toUUID))]
    });

    await loadAuthorizedSnapshotRemovalEntries({
      ...snapshotOperations,
      authorization,
      database,
      workspaceID
    });

    return publishEntries(database, {
      authorization,
      workspaceID,
      entries: entryIDs.map((entryID) => ({ entryID })),
      channel: input.channel,
      contributorIDs: input.contributorIDs,
      creatorID: getUserAuthorization(auth)?.userID,
      snapshotOperations,
      subscriptionPlan: auth.subscriptionPlan
    });
  }
);
const publishCollection = async (
  input: Parameters<typeof preparePublishCollection>[0]
): Promise<PublishCollectionResult> => {
  const snapshotEntryIDs = await preparePublishCollection(input);

  await syncEntrySnapshots(input.auth.workspaceID, snapshotEntryIDs);

  return commitPublishCollection({
    collectionIDs: input.collectionIDs,
    channel: input.channel,
    expectedSnapshotID: input.expectedSnapshotID,
    contributorIDs: input.contributorIDs,
    snapshotEntryIDs,
    auth: input.auth
  });
};

export { publishCollection };
