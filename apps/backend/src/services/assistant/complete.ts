import { type CompletionKind } from "@andesine/contracts/entities";
import { generateUUID } from "@andesine/server/primitives";
import { streamText } from "ai";
import {
  assertCompletionAccess,
  captureGeneration,
  completionModel,
  completionModelOptions,
  createCompletionInstructions,
  createCompletionPrompt,
  type Generation,
  loadCompletionContext,
  toSuggestion
} from "#backend/lib/assistant";
import {
  type EntryAuthorizationSource,
  loadEntryAuthorizationSources,
  withAuthorization
} from "#backend/lib/policy";
import { enforceRateLimit, RATE_LIMITS } from "#backend/lib/security";

interface CompleteInput {
  entryID: string;
  kind: CompletionKind;
  title: string;
  before: string;
  after: string;
  request?: string;
  signal?: AbortSignal;
}

const COMPLETION_TIMEOUT_MS = 10_000;

/** Free, so it has its own limits. */
const complete = withAuthorization<
  CompleteInput,
  EntryAuthorizationSource[],
  AsyncGenerator<string>
>(
  {
    actions: ({ resolved }) => ({
      entries: resolved.map(({ collectionID }) => ({ action: "entry:update", collectionID }))
    }),
    resolve: ({ database, input, workspaceID }) => {
      return loadEntryAuthorizationSources({ database, entryIDs: [input.entryID], workspaceID });
    }
  },
  async ({ auth, database, input, workspaceID }) => {
    const memberID = await assertCompletionAccess(auth, database, workspaceID);

    for (const [scope, limit] of [
      ["completion", RATE_LIMITS.completion],
      ["completion-daily", RATE_LIMITS.completionDaily]
    ] as const) {
      await enforceRateLimit({ scope, key: memberID, limit, message: "Too many suggestions" });
    }

    const context =
      input.kind === "onboarding" ? "" : await loadCompletionContext(memberID, input.entryID);
    const startedAt = Date.now();
    const generation: Generation = {
      userID: auth.session!.userID,
      workspaceID: auth.workspaceID,
      traceID: generateUUID(),
      model: completionModel.modelId,
      trigger: "ghost_text"
    };
    const timeout = AbortSignal.timeout(COMPLETION_TIMEOUT_MS);
    const { textStream } = streamText({
      model: completionModel,
      providerOptions: completionModelOptions,
      instructions: createCompletionInstructions(input),
      prompt: createCompletionPrompt(input, context),
      maxRetries: 0,
      abortSignal: input.signal ? AbortSignal.any([input.signal, timeout]) : timeout,
      onEnd: ({ usage }) => {
        captureGeneration(generation, { usage, latency: (Date.now() - startedAt) / 1000 });
      },
      // The whole error has the prompt.
      onError: ({ error }) => {
        console.error("Failed to suggest text", { error: String(error) });
        captureGeneration(generation, { isError: true });
      }
    });

    return toSuggestion(textStream, input);
  }
);

export { complete };
