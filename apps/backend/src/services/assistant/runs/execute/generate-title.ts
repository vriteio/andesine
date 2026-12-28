import { generateText } from "ai";
import {
  captureGeneration,
  completionModel,
  completionModelOptions,
  createTitlePrompt,
  type TitlePromptInput,
  toTitle
} from "#backend/lib/assistant";
import { type RunContext } from "./run";

interface GenerateTitleInput
  extends Pick<RunContext, "runID" | "sessionID" | "workspaceID" | "userID">, TitlePromptInput {
  instructions: string;
  maxLength?: number;
}

const TIMEOUT_MS = 10_000;

const generateTitle = async ({
  runID,
  sessionID,
  workspaceID,
  userID,
  instructions,
  maxLength,
  ...input
}: GenerateTitleInput): Promise<string> => {
  const startedAt = Date.now();

  try {
    const { text, usage } = await generateText({
      model: completionModel,
      providerOptions: completionModelOptions,
      instructions,
      prompt: createTitlePrompt(input),
      abortSignal: AbortSignal.timeout(TIMEOUT_MS)
    });

    captureGeneration(
      {
        userID,
        workspaceID,
        traceID: runID,
        sessionID,
        model: completionModel.modelId,
        trigger: "title"
      },
      { usage, latency: (Date.now() - startedAt) / 1000 }
    );

    return toTitle(text, maxLength);
  } catch (error) {
    // The whole error has the prompt.
    console.error("Failed to generate a title", { error: String(error) });

    return "";
  }
};

export { generateTitle };
