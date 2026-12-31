import { MAX_BULK_ITEMS } from "@andesine/contracts/limits";
import type { createClient } from "@andesine/sdk";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import * as z from "zod";

interface ToolContext {
  client: AndesineClient;
  appURL: string;
  imageOrigin?: string | null;
  extensionOrigin?: string | null;
  /** Whether the connection has the tools that apply and reject suggestions. */
  canChange?: boolean;
  workspaceID?: string;
  semanticSearch: boolean;
  /** The connected client's name, known after initialization. */
  clientName: () => string;
  checkpoints: CheckpointStore;
  notesHint: string;
}
/** Records which entries have a checkpoint version; claim is true only for the first edit. */
interface CheckpointStore {
  claim: (entryID: string) => Promise<boolean>;
  release: (entryID: string) => Promise<void>;
  saved?: (entryID: string, versionID: string) => void;
}
interface MovePlace {
  to?: string;
  before?: string;
  after?: string;
}
interface APIError extends Error {
  code: unknown;
  data?: unknown;
}

type AndesineClient = ReturnType<typeof createClient>;

// Also in the tools, as some clients cut the server's instructions before the syntax.
const MDX_HINT =
  " In MDX, link to an entry with [text](entry:/Collection/Entry) or [text](entry:ent_...); other relative links don't open in the app. ![alt](asset:ast_...) shows an image, and ![alt]() is an empty image block that a person fills later.";
const PAGE_SIZE = 100;
const TRASH_PATH = "/.Trash";
const targetsSchema = z
  .array(z.string())
  .min(1)
  .max(MAX_BULK_ITEMS)
  .describe("IDs or paths of the entries, or of the collections");

const toolResult = (value: Record<string, unknown>): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  structuredContent: value
});
/** The SDK's `AndesineAPIError` and the web app's `ORPCError` both have `code` and `data`. */
const isAPIError = (error: unknown): error is APIError => error instanceof Error && "code" in error;
/** The code, message, and hints, so agents can correct calls. */
const getErrorText = (error: unknown): string => {
  const apiError = isAPIError(error) ? error : undefined;
  const data =
    apiError?.data && typeof apiError.data === "object"
      ? (apiError.data as Record<string, unknown>)
      : {};
  const { hints, ...details } = data;
  const message = apiError
    ? `${String(apiError.code)}: ${apiError.message}`
    : error instanceof Error
      ? error.message
      : String(error);

  return [
    message,
    ...(Array.isArray(hints) ? hints.map((hint) => `Hint: ${String(hint)}`) : []),
    ...(Object.keys(details).length ? [`Details: ${JSON.stringify(details)}`] : [])
  ].join("\n");
};
const toolError = (error: unknown): CallToolResult => ({
  content: [{ type: "text", text: getErrorText(error) }],
  isError: true
});
const runTool = <Input>(handler: (input: Input) => Promise<Record<string, unknown>>) => {
  return async (input: Input): Promise<CallToolResult> => {
    try {
      return toolResult(await handler(input));
    } catch (error) {
      return toolError(error);
    }
  };
};
/** The migration a change started, as tool results report it. */
const getMigrationSummary = (result: { migrationID: string | null; totalEntries: number }) => {
  return result.migrationID
    ? { migration: { id: result.migrationID, totalEntries: result.totalEntries } }
    : {};
};
/** An entry by ID (`ent_...`) or name path (`/...`), as the `entry` parameter of tools takes it. */
const entrySelector = (entry: string): { id: string } | { path: string } => {
  if (entry.startsWith("ent_")) return { id: entry };
  if (entry.startsWith("/")) return { path: entry };

  throw new Error(`Use an entry ID (ent_...) or a path that starts with /, not ${entry}`);
};
const resolveEntryID = async (context: ToolContext, entry: string): Promise<string> => {
  const selector = entrySelector(entry);

  if ("id" in selector) return selector.id;

  return (await context.client.entries.get({ path: selector.path })).id;
};
/** A collection target by ID (`coll_...`) or name path, where `/` is the top level. */
const collectionTarget = (collection: string) => {
  if (collection.startsWith("coll_")) return { collectionID: collection };
  if (collection.startsWith("/")) return { collectionPath: collection };

  throw new Error(`Use a collection ID (coll_...) or a path that starts with /, not ${collection}`);
};
const getParentPath = (path: string): string => path.replace(/\/[^/]+\/?$/, "") || "/";
const resolveCollectionID = async (context: ToolContext, collection: string): Promise<string> => {
  if (collection.startsWith("coll_")) return collection;

  const collectionPath = collectionTarget(collection).collectionPath!;
  const parentPath = getParentPath(collectionPath);

  let cursor: string | undefined;

  do {
    const page = await context.client.collections.list({
      collectionPath: parentPath,
      cursor,
      limit: PAGE_SIZE
    });
    const match = page.data.find(({ path }) => path === collectionPath);

    if (match) return match.id;

    cursor = page.pagination.nextCursor ?? undefined;
  } while (cursor);

  throw new Error(`Collection ${collection} not found`);
};
/** IDs of targets that share a parent collection, from its lists; can leave out some targets. */
const listTargetIDs = async (
  { client }: ToolContext,
  kind: "entry" | "collection",
  targets: string[]
): Promise<Map<string, string>> => {
  const ids = new Map<string, string>();
  const siblings = new Map<string, string[]>();

  for (const target of new Set(targets)) {
    if (!target.startsWith("/")) continue;

    const parentPath = getParentPath(target);

    siblings.set(parentPath, [...(siblings.get(parentPath) ?? []), target]);
  }

  for (const [collectionPath, paths] of siblings) {
    let cursor: string | undefined;

    // Fewer pages than targets, so a large collection at most doubles the single lookups.
    for (let pages = 1; pages < paths.length; pages += 1) {
      const input = { collectionPath, cursor, limit: PAGE_SIZE };
      const page = await (kind === "entry"
        ? client.entries.list(input)
        : client.collections.list(input));

      for (const { id, path } of page.data) ids.set(path, id);

      cursor = page.pagination.nextCursor ?? undefined;

      if (!cursor || paths.every((path) => ids.has(path))) break;
    }
  }

  return ids;
};
/** Resolves all targets before a change, so a wrong one changes nothing. */
const resolveTargets = async (
  context: ToolContext,
  kind: "entry" | "collection",
  targets: string[]
): Promise<string[]> => {
  const resolve = kind === "entry" ? resolveEntryID : resolveCollectionID;
  const listedIDs = await listTargetIDs(context, kind, targets);
  const ids = new Set<string>();

  for (const target of targets) {
    ids.add(listedIDs.get(target) ?? (await resolve(context, target)));
  }

  return [...ids];
};
const assertOnePlace = ({ to, before, after }: MovePlace) => {
  if ([to, before, after].filter(Boolean).length > 1) {
    throw new Error("Use only one of to, before, and after");
  }
};
const entryURL = (context: ToolContext, entryID: string): string | undefined => {
  return context.workspaceID ? `${context.appURL}/${context.workspaceID}/${entryID}` : undefined;
};
const createMemoryCheckpointStore = (): CheckpointStore => {
  const entryIDs = new Set<string>();

  return {
    claim: async (entryID) => {
      const first = !entryIDs.has(entryID);

      entryIDs.add(entryID);

      return first;
    },
    release: async (entryID) => {
      entryIDs.delete(entryID);
    }
  };
};
/**
 * Saves a version once per session and entry, before the first edit, so people can restore
 * the content from before an agent's changes. Skipped without the versions permission; other
 * failures stop the edit.
 */
const saveCheckpoint = async (context: ToolContext, entryID: string): Promise<void> => {
  if (!(await context.checkpoints.claim(entryID))) return;

  try {
    const name = `Before ${context.clientName()} edits`.slice(0, 100);
    const { id } = await context.client.versions.create({ entryID, name });

    context.checkpoints.saved?.(entryID, id);
  } catch (error) {
    await context.checkpoints.release(entryID);

    if (error instanceof Error && "code" in error && error.code === "FORBIDDEN") return;

    throw error;
  }
};
/** Finds trash items for one tool call, with one list of the trash. */
const createTrashFinder = ({ client }: Pick<ToolContext, "client">) => {
  let trash: ReturnType<typeof client.trash.list> | undefined;

  /** By /.Trash path, or by bare ID when `byID`; deletes pass no `byID`, so a retry never purges. */
  return async (target: string, kind: "entry" | "collection", byID = false) => {
    const trashPath = target.startsWith(`${TRASH_PATH}/`);
    const trashID = byID && /^(ent|coll)_/.test(target);

    if (!trashPath && !trashID) return undefined;

    // shortcut: lists the whole trash; use a lookup by ID or path when trashes get large.
    trash ??= client.trash.list({});

    const { data } = await trash;
    const matches = data.filter(({ id, path }) => {
      return [id, `${TRASH_PATH}/${id}`, `${TRASH_PATH}${path}`].includes(target);
    });
    const [item] = matches;

    if (trashPath && !item) throw new Error(`${target} isn't in the trash`);

    if (matches.length > 1) {
      const ids = matches.map(({ id }) => `${TRASH_PATH}/${id}`).join(", ");

      throw new Error(`Several trash items have this path; use one of ${ids}`);
    }

    if (item && item.kind !== kind) throw new Error(`${target} is a ${item.kind}, not a ${kind}`);

    return item;
  };
};
export {
  MDX_HINT,
  PAGE_SIZE,
  TRASH_PATH,
  assertOnePlace,
  createTrashFinder,
  collectionTarget,
  createMemoryCheckpointStore,
  entrySelector,
  entryURL,
  getErrorText,
  isAPIError,
  resolveCollectionID,
  getMigrationSummary,
  resolveEntryID,
  resolveTargets,
  runTool,
  saveCheckpoint,
  targetsSchema,
  toolError,
  toolResult
};
export type { MovePlace, AndesineClient, CheckpointStore, ToolContext };
