import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { rankBetweenNeighbors } from "@andesine/contracts/primitives";
import * as z from "zod";
import {
  assertOnePlace,
  collectionTarget,
  createTrashFinder,
  entrySelector,
  entryURL,
  getErrorText,
  getMigrationSummary,
  MDX_HINT,
  PAGE_SIZE,
  resolveCollectionID,
  resolveEntryID,
  resolveTargets,
  runTool,
  saveCheckpoint,
  targetsSchema,
  type MovePlace,
  type ToolContext
} from "../context";

interface MoveInput extends MovePlace {
  kind: "entry" | "collection";
  name?: string;
  confirmedDataLoss?: boolean;
}

const entrySchema = z.string().describe("Entry ID (ent_...) or path (/Collection/Entry)");
const kindSchema = z.enum(["entry", "collection"]);
const fieldValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
  z.null()
]);
const operationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("replaceText"),
    find: z.string().min(1).describe("Text that occurs exactly once in one block's MDX"),
    replace: z.string()
  }),
  z.object({
    type: z.literal("replaceBlock"),
    id: z.string().describe("Block ID from fetch with format blocks"),
    mdx: z.string()
  }),
  z.object({
    type: z.literal("insertBlocks"),
    mdx: z.string(),
    before: z.string().optional().describe("Block ID to insert before"),
    after: z.string().optional().describe("Block ID to insert after"),
    position: z.enum(["start", "end"]).optional(),
    fragment: z.string().optional().describe("Fragment key for position")
  }),
  z.object({ type: z.literal("deleteBlocks"), ids: z.array(z.string()).min(1) }),
  z.object({
    type: z.literal("setField"),
    key: z.string().describe("Field name or key"),
    value: fieldValueSchema.describe("Property value, or MDX for a fragment")
  })
]);
const versionName = (name?: string) => (name ? { name } : {});

const registerCreateCollection = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "create_collection",
    {
      title: "Create a collection",
      description:
        "Creates an empty collection. create_entry with a path creates missing collections itself, so use this only for a collection that starts empty, or that entries move into.",
      inputSchema: {
        parent: z
          .string()
          .default("/")
          .describe("Parent collection ID or path; / is the top level"),
        name: z.string().min(1)
      },
      annotations: {
        title: "Create a collection",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    runTool(async ({ parent, name }) => {
      const target = collectionTarget(parent);
      const { id } = await context.client.collections.create({
        name,
        ...("collectionID" in target
          ? { parentID: target.collectionID }
          : { parentPath: target.collectionPath })
      });

      return { id };
    })
  );
};
const registerCreateEntry = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "create_entry",
    {
      title: "Create an entry",
      description: `Creates an entry. Give path (/Collection/Entry; missing collections are created) or collection and name. mdx sets the content (the H1 is the title); fields sets schema fields by name. In a collection with a schema, all content goes inside its fields, so use fields, or <Fragment> and <Property> in mdx. template starts from an entry in /.Templates (instead of mdx): its content, or in a collection with a schema, its fields with matching names; fields then override them. Images by URL can't be imported here.${MDX_HINT}${context.notesHint}`,
      inputSchema: {
        path: z.string().optional().describe("Full path of the new entry"),
        collection: z.string().optional().describe("Existing parent collection ID or path"),
        name: z.string().optional(),
        mdx: z.string().optional(),
        fields: z.record(z.string(), fieldValueSchema).optional(),
        template: z
          .string()
          .optional()
          .describe("Template entry ID (ent_...) or path in /.Templates")
      },
      annotations: {
        title: "Create an entry",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    runTool(async ({ path, collection, name, mdx, fields, template }) => {
      if (name && mdx !== undefined) {
        throw new Error("Use name or mdx, not both: the MDX H1 is the entry's name");
      }

      const entry = await context.client.entries.create({
        ...(path ? { path } : {}),
        ...(collection ? collectionTarget(collection) : {}),
        ...(name ? { name } : {}),
        mdx,
        fields,
        ...(template ? { templateID: await resolveEntryID(context, template) } : {})
      });

      // A new entry has nothing to restore.
      await context.checkpoints.claim(entry.id);

      return { id: entry.id, name: entry.name, path: entry.path, url: entryURL(context, entry.id) };
    })
  );
};
const registerEditEntry = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "edit_entry",
    {
      title: "Edit an entry",
      description: `Changes parts of an entry with operations, applied in order; all or none apply. Use this for all changes to existing content. replaceText needs text that occurs once in one block; block IDs come from fetch with format blocks. Live edits by people in other blocks are kept. name also renames the entry.${MDX_HINT}${context.notesHint}`,
      inputSchema: {
        entry: entrySchema,
        operations: z.array(operationSchema).min(1),
        expectedHash: z
          .string()
          .optional()
          .describe("Hash from fetch; the edit fails if the content changed since"),
        name: z.string().optional().describe("New name and title"),
        versionName: z.string().optional().describe("Also save the result as a named version")
      },
      annotations: {
        title: "Edit an entry",
        readOnlyHint: false,
        // Operations can replace and remove content.
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    runTool(async ({ entry, operations, expectedHash, name, versionName: version }) => {
      const id = await resolveEntryID(context, entry);

      await saveCheckpoint(context, id);

      const result = await context.client.entries.update({
        id,
        operations,
        expectedHash,
        name,
        ...(version !== undefined && { version: versionName(version) })
      });

      return { id, hash: result.hash, version: result.version, url: entryURL(context, id) };
    })
  );
};
const registerWriteEntry = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "write_entry",
    {
      title: "Replace an entry's content",
      description: `Replaces the whole content of an entry with MDX. Use only for full rewrites or when asked; prefer edit_entry. Needs expectedHash from fetch. Unchanged blocks keep their IDs.${MDX_HINT}${context.notesHint}`,
      inputSchema: {
        entry: entrySchema,
        mdx: z.string(),
        expectedHash: z.string().describe("Hash from fetch"),
        versionName: z.string().optional().describe("Also save the result as a named version")
      },
      annotations: {
        title: "Replace an entry's content",
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    runTool(async ({ entry, mdx, expectedHash, versionName: version }) => {
      const id = await resolveEntryID(context, entry);

      await saveCheckpoint(context, id);

      const result = await context.client.entries.update({
        id,
        mdx,
        expectedHash,
        ...(version !== undefined && { version: versionName(version) })
      });

      return { id, hash: result.hash, version: result.version, url: entryURL(context, id) };
    })
  );
};
/** The name is saved first, so a failed move must say that the name did change. */
const moveAfterRename = async <Result>(renamed: boolean, move: () => Promise<Result>) => {
  try {
    return await move();
  } catch (error) {
    if (renamed && error instanceof Error) {
      error.message = `The name was changed, but the move failed: ${error.message}`;
    }

    throw error;
  }
};
const loadSiblings = async ({ client }: ToolContext, kind: MoveInput["kind"], target: string) => {
  const items: Array<{ id: string; order?: string }> = [];
  const { id, path } = await (kind === "entry"
    ? client.entries.get(entrySelector(target))
    : client.collections.get(collectionTarget(target)));
  const collectionPath = path.slice(0, path.lastIndexOf("/")) || "/";

  let cursor: string | undefined;

  do {
    const input = { collectionPath, cursor, limit: PAGE_SIZE };
    const page = await (kind === "entry"
      ? client.entries.list(input)
      : client.collections.list(input));

    items.push(...page.data);
    cursor = page.pagination.nextCursor ?? undefined;
  } while (cursor);

  return { id, path, collectionPath, items };
};
/** Loads the siblings once for all targets, and keeps them current after each move. */
const createSiblingMover = (context: ToolContext, input: MoveInput) => {
  const { kind, before, after, confirmedDataLoss } = input;

  let siblings: Awaited<ReturnType<typeof loadSiblings>> | undefined;

  return async (id: string) => {
    siblings ??= await loadSiblings(context, kind, (before ?? after)!);

    const { collectionPath } = siblings;
    const items = siblings.items.filter((item) => item.id !== id);
    const siblingIndex = items.findIndex((item) => item.id === siblings!.id);

    if (siblingIndex === -1) throw new Error(`The item can't be placed next to ${siblings.path}`);

    const index = after ? siblingIndex + 1 : siblingIndex;

    if (kind === "collection") {
      const moved = await context.client.collections.move({
        id,
        newParentPath: collectionPath,
        index,
        confirmedDataLoss
      });

      items.splice(index, 0, { id });
      siblings.items = items;

      return moved;
    }

    // Entries are listed from the highest rank to the lowest.
    const order = rankBetweenNeighbors(items[index]?.order, items[index - 1]?.order);
    const moved = await context.client.entries.move({
      id,
      collectionPath,
      order,
      confirmedDataLoss
    });

    items.splice(index, 0, { id, order: moved.order });
    siblings.items = items;

    return moved;
  };
};
const moveTarget = async (
  context: ToolContext,
  target: string,
  input: MoveInput,
  findTrashItem: ReturnType<typeof createTrashFinder>,
  moveNextToSibling: ReturnType<typeof createSiblingMover>
) => {
  const { kind, name, to, before, after, confirmedDataLoss } = input;
  const hasPlace = Boolean(to || before || after);
  const trashItem = await findTrashItem(target, kind, true);

  if (trashItem) {
    await context.client.trash.restore({ ids: [trashItem.id], confirmedDataLoss });

    if (!name && !hasPlace) return { restored: trashItem.id };
  }

  if (kind === "entry") {
    const id = await resolveEntryID(context, trashItem?.id ?? target);

    if (name) await context.client.entries.update({ id, name });
    if (!hasPlace) return { id, url: entryURL(context, id) };

    const moved = await moveAfterRename(Boolean(name), () => {
      if (!to) return moveNextToSibling(id);

      return context.client.entries.move({ id, ...collectionTarget(to), confirmedDataLoss });
    });

    return { id, url: entryURL(context, id), ...getMigrationSummary(moved) };
  }

  const id = await resolveCollectionID(context, trashItem?.id ?? target);

  if (name) await context.client.collections.update({ id, name });
  if (!hasPlace) return { id };

  const moved = await moveAfterRename(Boolean(name), () => {
    if (!to) return moveNextToSibling(id);

    const parent = collectionTarget(to);

    return context.client.collections.move({
      id,
      ...("collectionID" in parent
        ? { newParentID: parent.collectionID }
        : { newParentPath: parent.collectionPath }),
      confirmedDataLoss
    });
  });

  return { id, ...getMigrationSummary(moved) };
};
const registerMove = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "move",
    {
      title: "Rename or move",
      description:
        "Moves entries or collections to another collection (to; / is the top level) or next to a sibling (before or after, also to change the order in a collection), renames one (name), or both. Targets keep their given order next to a sibling. Targets move one by one: failed lists those that didn't. A target in /.Trash is restored first, to its old place (or the top level when that is gone). A move or restore that changes the schema can start a migration of the content, which fails until confirmedDataLoss is true. The result of a move then has the migration; follow it with get_migration. A restore runs its migration in the background and returns no ID.",
      inputSchema: {
        kind: kindSchema,
        targets: targetsSchema,
        name: z.string().optional().describe("New name, with one target"),
        to: z.string().optional().describe("New parent collection ID or path"),
        before: z
          .string()
          .optional()
          .describe(
            "ID or path of the item of the same kind to put the targets before, in its collection; use instead of to"
          ),
        after: z.string().optional().describe("Like before, but puts the targets after the item"),
        confirmedDataLoss: z
          .boolean()
          .optional()
          .describe(
            "Accepts that a schema migration caused by the move or restore can remove content. Set it only after reviewing the content and the target schema."
          )
      },
      annotations: {
        title: "Rename or move",
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    runTool(async ({ targets, ...input }) => {
      assertOnePlace(input);

      const findTrashItem = createTrashFinder(context);
      const moveNextToSibling = createSiblingMover(context, input);

      if (targets.length === 1) {
        return {
          moved: [await moveTarget(context, targets[0], input, findTrashItem, moveNextToSibling)]
        };
      }

      if (input.name) throw new Error("name needs exactly one target");

      const uniqueTargets = [...new Set(targets)];
      const moved: Array<Awaited<ReturnType<typeof moveTarget>>> = [];
      const failed: Array<{ target: string; error: string }> = [];

      // Each one goes directly after the sibling, so the last goes first.
      if (input.after) uniqueTargets.reverse();

      for (const target of uniqueTargets) {
        try {
          moved.push(await moveTarget(context, target, input, findTrashItem, moveNextToSibling));
        } catch (error) {
          failed.push({ target, error: getErrorText(error) });
        }
      }

      return { moved, ...(failed.length && { failed }) };
    })
  );
};
const registerDelete = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "delete",
    {
      title: "Delete",
      description:
        "Deletes entries, or collections with everything in them, to /.Trash, where they stay for 30 days. move restores them. Delete /.Trash/<old path> or /.Trash/<ID> targets to remove them for good; this can't be undone. A bare ID is never removed for good.",
      inputSchema: { kind: kindSchema, targets: targetsSchema },
      annotations: {
        title: "Delete",
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    runTool(async ({ kind, targets }) => {
      const findTrashItem = createTrashFinder(context);
      const trashIDs: string[] = [];
      const others: string[] = [];

      for (const target of targets) {
        const trashItem = await findTrashItem(target, kind);

        if (trashItem) trashIDs.push(trashItem.id);
        else others.push(target);
      }

      const ids = await resolveTargets(context, kind, others);

      if (ids.length) {
        await (kind === "entry"
          ? context.client.entries.bulkDelete({ ids })
          : context.client.collections.bulkDelete({ ids }));
      }

      if (trashIDs.length) await context.client.trash.delete({ ids: trashIDs });

      return {
        ...(ids.length && { deleted: ids }),
        ...(trashIDs.length && { deletedPermanently: trashIDs })
      };
    })
  );
};
const registerSaveVersion = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "save_version",
    {
      title: "Save a version",
      description:
        "Saves a version of an entry's current content, or of supplied MDX without changing the content.",
      inputSchema: {
        entry: entrySchema,
        name: z.string().max(100).optional(),
        mdx: z.string().optional().describe("Content of the version, instead of the current one")
      },
      annotations: {
        title: "Save a version",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    runTool(async ({ entry, name, mdx }) => {
      const entryID = await resolveEntryID(context, entry);
      const version = await context.client.versions.create({ entryID, name, mdx });

      return { id: version.id, name: version.name, hash: version.hash };
    })
  );
};
const registerRevertVersion = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "revert_version",
    {
      title: "Restore a version",
      description:
        "Restores an entry to a saved version, or a collection's schema to a saved schema version. For an entry, unsaved current content is saved as a version first. For a schema, unapplied draft changes are saved as a version, and a migration can start; follow it with get_migration. This doesn't bring back content that entries lost in an earlier migration; restore that from the versions of each entry.",
      inputSchema: {
        version: z.string().describe("Entry version ID (ver_...) or schema version ID (schv_...)"),
        confirmedDataLoss: z
          .boolean()
          .optional()
          .describe(
            "Needed for a schema version. Accepts that the change can remove content from entries. Set it only after reviewing the entries and the version."
          )
      },
      annotations: {
        title: "Restore a version",
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    runTool(async ({ version, confirmedDataLoss }) => {
      if (!version.startsWith("schv_")) {
        return { ...(await context.client.versions.revert({ id: version })) };
      }

      if (!confirmedDataLoss) {
        throw new Error(
          "Restoring a schema version can remove content from entries. Review the version with get_schema, then set confirmedDataLoss."
        );
      }

      const restored = await context.client.schemaVersions.revert({
        id: version,
        confirmedDataLoss: true
      });

      return {
        changed: restored.changed,
        schemaVersionID: restored.schemaVersionID,
        ...getMigrationSummary(restored)
      };
    })
  );
};

const writeTools = {
  create_collection: registerCreateCollection,
  create_entry: registerCreateEntry,
  edit_entry: registerEditEntry,
  write_entry: registerWriteEntry,
  move: registerMove,
  delete: registerDelete,
  save_version: registerSaveVersion,
  revert_version: registerRevertVersion
};

export { writeTools };
