import { createClient } from "@andesine/sdk";
import { generateText, isStepCount } from "ai";
import {
  type ActiveRun,
  assistantModel,
  assistantModelOptions,
  captureGeneration,
  closeRun,
  createNotesPrompt,
  createNoteTool,
  type FinishedRun,
  getNoteCollectionIDs,
  NOTES_INSTRUCTIONS,
  openRun
} from "#backend/lib/assistant";
import { config } from "#backend/lib/config";
import { loadAuthorizedCollectionTree } from "#backend/lib/policy";
import { Auth } from "#backend/services/auth";
import { loadNotes } from "../../load-notes";

interface SaveNotesInput extends FinishedRun {
  run: ActiveRun;
  sessionID: string;
  entryIDs: string[];
  fetch: typeof fetch;
  signal: AbortSignal;
  refreshAccess(): Promise<void>;
}

const MAX_STEPS = 4;
const TIMEOUT_MS = 2 * 60 * 1000;

const saveNotes = async ({ run, entryIDs, signal, refreshAccess, ...input }: SaveNotesInput) => {
  const { workspaceID, userID, assistant } = run;
  const token = openRun(run);

  try {
    const auth = await Auth.getSessionData({
      headers: new Headers({ Authorization: `Bearer ${token}` })
    });
    const tree = await loadAuthorizedCollectionTree({ auth });
    const [notesID] = getNoteCollectionIDs(tree);

    if (!notesID || !tree.canEntry(notesID, "entry:update")) return;

    const client = createClient({
      baseURL: config.PUBLIC_API_URL,
      fetch: input.fetch,
      apiKey: token
    });

    await generateText({
      model: assistantModel,
      providerOptions: assistantModelOptions,
      instructions: NOTES_INSTRUCTIONS,
      prompt: createNotesPrompt(input, await loadNotes({ auth, entryIDs })),
      tools: createNoteTool(client, refreshAccess),
      stopWhen: isStepCount(MAX_STEPS),
      abortSignal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      onStepEnd: ({ usage, performance, toolCalls }) => {
        captureGeneration(
          {
            userID,
            workspaceID,
            traceID: assistant.runID,
            sessionID: input.sessionID,
            model: assistantModel.modelId,
            trigger: "notes"
          },
          {
            usage,
            latency: performance.responseTimeMs / 1000,
            tools: toolCalls.map(({ toolName }) => toolName)
          }
        );
      }
    });
  } finally {
    closeRun(token);
  }
};

export { saveNotes };
