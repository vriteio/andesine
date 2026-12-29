import { toUUID } from "@andesine/contracts/primitives";
import {
  type DatabaseTransaction as Database,
  effectiveSchemaRevisions,
  entries
} from "@andesine/server/database";
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import {
  assertCompletionAccess,
  getNoteCollectionIDs,
  loadRunScope,
  saveCompletionContext
} from "#backend/lib/assistant";
import {
  type EntryAuthorizationSource,
  loadAuthorizedCollectionTree,
  loadEntryAuthorizationSources,
  type SessionData,
  withAuthorization
} from "#backend/lib/policy";
import { COMMANDS_NOTE_PATH } from "#backend/lib/onboarding";
import { createDocumentAuthorizer } from "#backend/lib/search/current-scope";
import { searchIndex } from "#backend/lib/search/retrieval";
import { enforceRateLimit, RATE_LIMITS } from "#backend/lib/security";

interface PrepareCompletionInput {
  entryID: string;
  title: string;
  headings: string[];
}

const MAX_NOTES = 6;
const MAX_PAGES = 4;
// With 1, the search groups by entry and finds no matches by meaning.
const CHUNKS_PER_ENTRY = 2;
const MAX_SIBLINGS = 30;
const MAX_PAGE_VECTOR_DISTANCE = 0.7;
const SEARCH_TIMEOUT_MS = 3000;

const loadCollectionDetails = async (
  database: Database,
  workspaceID: string,
  collectionID: string | null,
  entryID: string
) => {
  const [siblings, [revision]] = await Promise.all([
    database
      .select({ name: entries.name })
      .from(entries)
      .where(
        and(
          eq(entries.workspaceID, workspaceID),
          collectionID ? eq(entries.collectionID, collectionID) : isNull(entries.collectionID),
          ne(entries.id, entryID),
          isNull(entries.deletedAt)
        )
      )
      .orderBy(desc(entries.rank))
      .limit(MAX_SIBLINGS),
    collectionID
      ? database
          .select({ definition: effectiveSchemaRevisions.definition })
          .from(effectiveSchemaRevisions)
          .where(
            and(
              eq(effectiveSchemaRevisions.workspaceID, workspaceID),
              eq(effectiveSchemaRevisions.collectionID, collectionID),
              eq(effectiveSchemaRevisions.active, true)
            )
          )
      : []
  ]);

  return {
    siblings: siblings.flatMap(({ name }) => name || []),
    fields: revision?.definition.fields ?? []
  };
};
const searchRelated = async (
  database: Database,
  auth: SessionData,
  input: PrepareCompletionInput
) => {
  const tree = await loadAuthorizedCollectionTree({ auth });
  const noteCollectionIDs = getNoteCollectionIDs(tree);
  const search = (collectionIDs: string[], limit: number) => {
    return searchIndex({
      workspaceID: auth.workspaceID,
      query: [input.title, ...input.headings].join("\n"),
      scope: "current",
      semantic: true,
      filters: [],
      allowedCollectionIDs: collectionIDs,
      // More, as the entry finds itself.
      limit: limit + CHUNKS_PER_ENTRY,
      maxChunksPerEntry: CHUNKS_PER_ENTRY,
      authorizeDocuments: createDocumentAuthorizer(tree, database, toUUID(auth.workspaceID)),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS)
    }).then((matches) => {
      return matches.filter(({ document }) => document.entryID !== input.entryID).slice(0, limit);
    });
  };
  const readable = tree.collections.filter(({ id }) => tree.canEntry(id, "entry:read"));
  const notesIDs = readable.filter(({ id }) => noteCollectionIDs.includes(id)).map(({ id }) => id);
  const pageIDs = readable.filter(({ hidden }) => !hidden).map(({ id }) => id);
  const [notes, pages] = await Promise.all([
    notesIDs.length ? search(notesIDs, MAX_NOTES) : [],
    pageIDs.length ? search(pageIDs, MAX_PAGES) : []
  ]);

  return {
    notes: notes.map(({ document }) => document).filter(({ path }) => path !== COMMANDS_NOTE_PATH),
    pages: pages
      .filter(({ vectorDistance = 0 }) => vectorDistance <= MAX_PAGE_VECTOR_DISTANCE)
      .map(({ document }) => document)
  };
};
/** Only content that all the entry's readers can read. */
const prepareCompletion = withAuthorization<
  PrepareCompletionInput,
  EntryAuthorizationSource[],
  void
>(
  {
    actions: ({ resolved }) => ({
      entries: resolved.map(({ collectionID }) => ({ action: "entry:update", collectionID }))
    }),
    resolve: ({ database, input, workspaceID }) => {
      return loadEntryAuthorizationSources({ database, entryIDs: [input.entryID], workspaceID });
    }
  },
  async ({ auth, database, input, resolved, workspaceID }) => {
    const memberID = await assertCompletionAccess(auth, database, workspaceID);

    await enforceRateLimit({
      scope: "completion-context",
      key: memberID,
      limit: RATE_LIMITS.completionContext,
      message: "Too many suggestions"
    });

    const { entryID } = input;
    const collectionID = resolved[0].collectionID ? toUUID(resolved[0].collectionID) : null;
    const [details, scope] = await Promise.all([
      loadCollectionDetails(database, workspaceID, collectionID, toUUID(entryID)),
      loadRunScope({ workspaceID, entryID: toUUID(entryID), collectionID, memberID })
    ]);
    const readersAuth: SessionData = {
      ...auth,
      id: `assistant:${entryID}`,
      type: "assistant",
      assistant: {
        memberID,
        runID: entryID,
        entryID,
        private: false,
        canSaveNotes: false,
        entryOnly: scope.entryOnly,
        readableCollectionIDs: scope.readableCollectionIDs
      }
    };
    const related = scope.entryOnly
      ? undefined
      : await searchRelated(database, readersAuth, input).catch((error: unknown) => {
          console.error("Failed to find content for suggestions", { error: String(error) });

          return undefined;
        });

    await saveCompletionContext(memberID, entryID, {
      notes: related?.notes ?? [],
      pages: related?.pages ?? [],
      fields: details.fields,
      siblings: scope.entryOnly ? [] : details.siblings
    });
  }
);

export { prepareCompletion };
