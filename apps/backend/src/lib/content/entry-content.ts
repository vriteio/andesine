import { contents, entries, type DatabaseTransaction as Database } from "@andesine/server/database";
import { assertRecordedContent, contentSchemaInvalidError } from "@andesine/server/schema";
import { type ContentSchemaIssue } from "@andesine/contracts/schema";
import { normalizeEntryDocument } from "@andesine/document/tiptap";
import { RESERVED_ELEMENT_NAMES, type ContentNode } from "@andesine/document";
import { createContentState, type ContentState } from "#backend/collaboration";
import { ORPCError } from "@orpc/server";
import { type AuthorizedCollectionTree } from "#backend/lib/policy";
import { toEntryID, toUUID } from "@andesine/contracts/primitives";
import { and, eq, inArray } from "drizzle-orm";
import { getLinkedEntryIDs, resolveEntryLinks, type ContentPaths } from "./links";
import { HIDDEN_COLLECTION_LABELS, loadHiddenScope, type HiddenScope } from "./hidden";

interface PrepareEntryContentInput {
  /** Left out for an entry that isn't created yet, as errors must not reference it. */
  entryID?: string;
  /** The entry's collection; needed when `entryID` is left out, and saves a query otherwise. */
  collectionID?: string | null;
  schemaRevisionID: string | null;
  document: ContentNode;
  /** The caller's access, for the entries that links point to. */
  authorization: AuthorizedCollectionTree;
  paths?: ContentPaths;
  linkedEntryIDs?: Set<string>;
  /** The built-ins, when the caller has loaded them already. */
  hiddenScope?: HiddenScope;
}

const findReservedElement = (
  node: ContentNode,
  path: Array<string | number> = []
): ContentSchemaIssue | null => {
  const name = node.attrs?.name;

  if (node.type === "element" && RESERVED_ELEMENT_NAMES.includes(String(name))) {
    return {
      code: "invalid_structure",
      message: `${String(name)} is a reserved Element name`,
      path
    };
  }

  for (const [index, child] of (node.content || []).entries()) {
    const issue = findReservedElement(child, [...path, "content", index]);

    if (issue) return issue;
  }

  return null;
};
const loadEntryCollectionID = async (
  database: Database,
  workspaceID: string,
  input: PrepareEntryContentInput
): Promise<string | null> => {
  if (input.collectionID !== undefined || !input.entryID) return input.collectionID ?? null;

  const [entry] = await database
    .select({ collectionID: entries.collectionID })
    .from(entries)
    .where(and(eq(entries.workspaceID, workspaceID), eq(entries.id, toUUID(input.entryID))));

  return entry?.collectionID ?? null;
};
/** The links an entry has now, which stay valid even if a rule changed since they were made. */
const loadStoredLinkedEntryIDs = async (
  database: Database,
  entryID: string
): Promise<Set<string>> => {
  const [stored] = await database
    .select({ document: contents.document })
    .from(contents)
    .where(eq(contents.entryID, toUUID(entryID)));

  return stored?.document ? getLinkedEntryIDs(stored.document as ContentNode) : new Set();
};
// Hidden entries never publish, so only agent notes may link to them, and only from each other.
const assertNoHiddenLinks = async (
  database: Database,
  workspaceID: string,
  document: ContentNode,
  input: PrepareEntryContentInput
): Promise<void> => {
  const linkedEntryIDs = [...getLinkedEntryIDs(document)];

  if (!linkedEntryIDs.length) return;

  const scope = input.hiddenScope ?? (await loadHiddenScope(database, workspaceID));
  const source = scope.getHiddenCollection(
    await loadEntryCollectionID(database, workspaceID, input)
  );
  const linkedEntries = await database
    .select({ id: entries.id, collectionID: entries.collectionID })
    .from(entries)
    .where(
      and(eq(entries.workspaceID, workspaceID), inArray(entries.id, linkedEntryIDs.map(toUUID)))
    );
  const invalid = linkedEntries.flatMap(({ id, collectionID }) => {
    const target = scope.getHiddenCollection(collectionID);

    return target && (target !== source || target === ".Templates") ? [{ id, target }] : [];
  });

  if (!invalid.length) return;

  const existing =
    input.linkedEntryIDs ??
    (input.entryID ? await loadStoredLinkedEntryIDs(database, input.entryID) : new Set<string>());
  const added = invalid.find(({ id }) => !existing.has(toEntryID(id)));

  if (!added) return;

  throw new ORPCError("CONTENT_LINK_INVALID", {
    status: 409,
    message: `Links to ${HIDDEN_COLLECTION_LABELS[added.target]} aren't allowed here`,
    data: {
      hints: [
        "Remove the link, or keep its text. Agent notes can link to each other; any entry can link to entries outside /.Agent and /.Templates."
      ]
    }
  });
};
/**
 * Checks supplied content against the editor and the recorded schema, and applies the editor's
 * normalization, so opening it in the editor changes nothing.
 */
const prepareEntryContent = async (
  database: Database,
  workspaceID: string,
  input: PrepareEntryContentInput
): Promise<ContentState> => {
  const context = { entryID: input.entryID, schemaRevisionID: input.schemaRevisionID };
  const document = await resolveEntryLinks(
    database,
    workspaceID,
    input.document,
    input.authorization,
    input.paths,
    input.linkedEntryIDs
  );
  const reservedElement = findReservedElement(document);

  await assertNoHiddenLinks(database, workspaceID, document, input);

  let content: ContentState;

  if (reservedElement) throw contentSchemaInvalidError(context, [reservedElement], 409);

  try {
    content = createContentState(normalizeEntryDocument(document));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Content doesn't match the editor";

    throw contentSchemaInvalidError(
      context,
      [{ code: "invalid_structure", message, path: [] }],
      409
    );
  }

  await assertRecordedContent(
    database,
    workspaceID,
    { ...context, document: content.document },
    409
  );

  return content;
};
const setContentTitle = (document: ContentNode, name: string): ContentNode => ({
  ...document,
  content: document.content?.map((node) => {
    return node.type === "title" ? { ...node, content: [{ type: "text", text: name }] } : node;
  })
});
/** @param changedIDs Entries of a bulk call that kept the change; they mustn't be changed again. */
const contentHashMismatchError = (hash: string, changedIDs: string[] = []) => {
  return new ORPCError("CONTENT_HASH_MISMATCH", {
    status: 409,
    message: "The current content has a different hash than expected",
    data: {
      hash,
      ...(changedIDs.length && { changedIDs }),
      hints: [
        "Read the entry again, apply the change to the current content, and retry.",
        ...(changedIDs.length
          ? ["The changedIDs entries already have the change; leave them out of the retry."]
          : [])
      ]
    }
  });
};

export { contentHashMismatchError, prepareEntryContent, setContentTitle };
