import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { MAX_BULK_ITEMS } from "@andesine/contracts/limits";
import { publishingChannelCodeType } from "@andesine/contracts/publishing";
import * as z from "zod";
import {
  isAPIError,
  resolveCollectionID,
  resolveEntryID,
  resolveTargets,
  runTool,
  targetsSchema,
  type ToolContext
} from "../context";

type ChannelContent = Awaited<ReturnType<ToolContext["client"]["publishing"]["getChannelContent"]>>;

const MAX_STATUS_ITEMS = 300;
const channelSchema = publishingChannelCodeType
  .default("published")
  .describe("Publishing channel code");
const publishSchema = {
  kind: z.enum(["entry", "collection"]).describe("collection publishes or unpublishes its tree"),
  targets: targetsSchema,
  channel: channelSchema
};
const publishAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true
};

const loadChannelContent = async (
  context: ToolContext,
  channel: string,
  collectionID: string | null
): Promise<ChannelContent | undefined> => {
  if (!collectionID) return undefined;

  try {
    return await context.client.publishing.getChannelContent({ channel, collectionID });
  } catch (error) {
    // The collection isn't in a published tree.
    if (isAPIError(error) && error.code === "BAD_REQUEST") return undefined;

    throw error;
  }
};
/** The collection and its ancestors in the published tree, from the root. */
const getCollectionLine = ({ collections }: ChannelContent, collectionID: string | null) => {
  const line: string[] = [];

  let current = collections.find((collection) => collection.collectionID === collectionID);

  while (current) {
    const { parentID } = current;

    line.unshift(current.collectionID);
    current = collections.find((collection) => collection.collectionID === parentID);
  }

  return line;
};
const getUnpublishedChanges = (content: ChannelContent, collectionID: string) => {
  const isPending = ({ status }: { status: string }) => status !== "published";
  const isInside = (id: string | null) => getCollectionLine(content, id).includes(collectionID);
  const collections = content.collections.filter((collection) => {
    return isPending(collection) && isInside(collection.collectionID);
  });
  const entries = content.entries.filter((entry) => {
    return isPending(entry) && isInside(entry.treeCollectionID);
  });

  return [
    ...collections.map((collection) => ({
      id: collection.collectionID,
      name: collection.name,
      status: collection.status,
      isNew: collection.status === "pending-publish",
      canDiscard: collection.canRevert
    })),
    ...entries.map((entry) => ({
      id: entry.entryID,
      name: entry.name,
      status: entry.status,
      isNew: entry.versionID === null,
      canDiscard: entry.canRevert
    }))
  ];
};
const registerGetPublishStatus = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "get_publish_status",
    {
      title: "Get the publish status",
      description:
        "Shows what isn't published as it is now. For an entry: the channels it's published to, and its status on the channel. For a collection: every changed collection and entry in its tree. status: published (no changes), changes, pending-publish (not on the channel yet), or pending-removal (deleted or moved away, but still on the channel). Without publishing, publishingEnabled is false. discard_changes takes root, snapshotID and the IDs from this result.",
      inputSchema: {
        kind: z.enum(["entry", "collection"]),
        target: z.string().describe("ID or path of the entry or collection"),
        channel: channelSchema
      },
      annotations: {
        title: "Get the publish status",
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false
      }
    },
    runTool(async ({ kind, target, channel }) => {
      if (kind === "collection") {
        const id = await resolveCollectionID(context, target);
        const content = await loadChannelContent(context, channel, id);

        if (!content) return { id, channel, publishingEnabled: false };

        const changes = getUnpublishedChanges(content, id);

        return {
          id,
          channel,
          publishingEnabled: true,
          root: getCollectionLine(content, id)[0],
          snapshotID: content.snapshotID,
          totalChanges: changes.length,
          changes: changes.slice(0, MAX_STATUS_ITEMS)
        };
      }

      const id = await resolveEntryID(context, target);
      const [{ collectionID }, publications] = await Promise.all([
        context.client.entries.get({ id }),
        context.client.publishing.listEntryPublications({ entryID: id })
      ]);
      const content = await loadChannelContent(context, channel, collectionID ?? null);
      const entry = content?.entries.find(({ entryID }) => entryID === id);

      return {
        id,
        publishedTo: publications.map(({ channel: { code }, publishedAt, version }) => ({
          channel: code,
          publishedAt,
          versionID: version.id
        })),
        channel,
        publishingEnabled: Boolean(content),
        ...(content &&
          entry && {
            status: entry.status,
            canDiscard: entry.canRevert,
            root: getCollectionLine(content, entry.treeCollectionID)[0],
            snapshotID: content.snapshotID
          })
      };
    })
  );
};
const enablePublishing = (context: ToolContext, ids: string[]) => {
  return context.client.publishing.bulkSetCollections({ ids, enabled: true, publish: false });
};
const enableEntryPublishing = async (context: ToolContext, entryIDs: string[]) => {
  const collectionIDs = new Set<string>();

  for (const id of entryIDs) {
    const { collectionID } = await context.client.entries.get({ id });

    if (!collectionID) throw new Error(`Move the entry ${id} into a collection to publish it`);

    collectionIDs.add(collectionID);
  }

  await enablePublishing(context, [...collectionIDs]);
};
const registerPublish = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "publish",
    {
      title: "Publish",
      description:
        "Publishes the current content of entries, or collection trees, to a channel, where sites and readers see it. If one can't be published, none is. version publishes a saved version of one entry instead. Publishing is off in new collections, and publish fails there unless enable is true.",
      inputSchema: {
        ...publishSchema,
        version: z
          .string()
          .optional()
          .describe("Version ID (ver_...) to publish, with one entry in targets"),
        enable: z
          .boolean()
          .default(false)
          .describe(
            "Turns on publishing for the collections, or the entries' collections, before publishing. Set it only after publish fails because publishing is off, and only when the user wants those collections public"
          )
      },
      annotations: { ...publishAnnotations, title: "Publish" }
    },
    runTool(async ({ kind, targets, channel, version, enable }) => {
      if (version && (kind !== "entry" || targets.length > 1)) {
        throw new Error("version needs exactly one entry in targets");
      }

      const ids = await resolveTargets(context, kind, targets);

      if (kind === "entry") {
        if (enable) await enableEntryPublishing(context, ids);

        await context.client.publishing.bulkPublishEntries({
          entries: ids.map((entryID) => ({ entryID, versionID: version })),
          channel
        });

        return { published: ids, channel };
      }

      if (enable) await enablePublishing(context, ids);

      const result = await context.client.publishing.bulkPublishCollections({ ids, channel });

      return { published: ids, channel, ...result };
    })
  );
};
const registerUnpublish = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "unpublish",
    {
      title: "Unpublish",
      description: "Removes entries, or collection trees, from a channel.",
      inputSchema: publishSchema,
      annotations: { ...publishAnnotations, title: "Unpublish" }
    },
    runTool(async ({ kind, targets, channel }) => {
      const ids = await resolveTargets(context, kind, targets);

      if (kind === "entry") {
        await context.client.publishing.bulkUnpublishEntries({ ids, channel });

        return { unpublished: ids, channel };
      }

      const result = await context.client.publishing.bulkUnpublishCollections({ ids, channel });

      return { unpublished: ids, channel, ...result };
    })
  );
};
const registerDiscardChanges = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "discard_changes",
    {
      title: "Discard unpublished changes",
      description:
        "Puts entries and collections back to what is published on a channel: content, names and places. A collection includes everything in its tree. Current content is saved as a version first. Items that aren't published move to the trash. Call get_publish_status first, and show the person what changes. To also publish, discard first, as each publish changes the snapshotID.",
      inputSchema: {
        root: z.string().describe("root from get_publish_status (coll_...)"),
        snapshotID: z.string().describe("snapshotID from get_publish_status"),
        items: z
          .array(z.string().regex(/^(ent|coll)_/))
          .min(1)
          .max(MAX_BULK_ITEMS)
          .describe("IDs of the entries (ent_...) and collections (coll_...)"),
        channel: channelSchema
      },
      annotations: { ...publishAnnotations, openWorldHint: false, title: "Discard changes" }
    },
    runTool(async ({ root, snapshotID, items, channel }) => {
      const result = await context.client.publishing.revertChanges({
        collectionID: root,
        snapshotID,
        channel,
        collectionIDs: items.filter((id) => id.startsWith("coll_")),
        entryIDs: items.filter((id) => id.startsWith("ent_"))
      });

      return { ...result };
    })
  );
};

const publishReadTools = { get_publish_status: registerGetPublishStatus };
const publishTools = {
  publish: registerPublish,
  unpublish: registerUnpublish,
  discard_changes: registerDiscardChanges
};

export { getUnpublishedChanges, publishReadTools, publishTools };
