import { getEntryNotePath } from "@andesine/contracts/content";
import { ORPCError } from "@orpc/server";
import { type AssistantNote, getNoteCollectionIDs } from "#backend/lib/assistant";
import { AGENT_NOTES_PATH, COMMANDS_NOTE_PATH, GENERAL_NOTE_NAME } from "#backend/lib/onboarding";
import { loadAuthorizedCollectionTree, type SessionData } from "#backend/lib/policy";
import { Entries } from "#backend/services/entries";

interface LoadNotesInput {
  auth: SessionData;
  entryIDs: string[];
  listOthers?: boolean;
}

const MAX_NOTES = 100;
const MAX_LOADED_NOTES = 20;

const loadEntryNote = async (auth: SessionData, entryID: string): Promise<AssistantNote[]> => {
  try {
    const { mdx } = await Entries.get({ auth, path: getEntryNotePath(entryID), format: "mdx" });

    return [{ name: `Entries/${entryID}`, mdx }];
  } catch (error) {
    if (error instanceof ORPCError && error.code === "NOT_FOUND") return [];

    throw error;
  }
};
const loadNotes = async ({
  auth,
  entryIDs,
  listOthers
}: LoadNotesInput): Promise<AssistantNote[]> => {
  const collectionIDs = getNoteCollectionIDs(await loadAuthorizedCollectionTree({ auth }));

  if (!collectionIDs.length || auth.assistant?.entryOnly) return [];

  const lists = await Promise.all(
    collectionIDs.map((collectionID) => Entries.list({ auth, collectionID, limit: MAX_NOTES }))
  );
  const [agentNotes, workspaceNotes = []] = lists.map(({ entries }) => entries);
  const general = workspaceNotes.filter(({ name }) => name === GENERAL_NOTE_NAME);
  const others = [
    ...workspaceNotes.filter(({ name }) => name !== GENERAL_NOTE_NAME),
    ...agentNotes.filter(({ path }) => path !== COMMANDS_NOTE_PATH)
  ];
  const loadList = (entries: typeof others, limit: number): Promise<AssistantNote[]> => {
    return Promise.all(
      entries.map(async ({ id, path }, index) => {
        const name = path.slice(AGENT_NOTES_PATH.length + 1);

        if (index >= limit) return { name };

        const { mdx } = await Entries.get({ auth, id, format: "mdx" });

        return { name, mdx };
      })
    );
  };
  const notes = await Promise.all([
    loadList(general, general.length),
    ...entryIDs.map((entryID) => loadEntryNote(auth, entryID)),
    loadList(others, listOthers ? 0 : MAX_LOADED_NOTES)
  ]);

  return notes.flat();
};

export { loadNotes };
