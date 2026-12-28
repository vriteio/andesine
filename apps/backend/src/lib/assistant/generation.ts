import { type LanguageModelUsage } from "ai";
import { captureModelCall, type ModelCall } from "#backend/lib/analytics";
import { assistantBaseURL, completionBaseURL } from "./model";

interface Generation extends Pick<ModelCall, "workspaceID" | "traceID" | "sessionID" | "model"> {
  userID: string;
  trigger:
    "mention" | "conversation" | "ghost_text" | "notes" | "summary" | "title" | "answer_check";
}
interface GenerationResult extends Pick<ModelCall, "latency" | "isError"> {
  usage?: LanguageModelUsage;
  tools?: string[];
}

const captureGeneration = (
  generation: Generation,
  { usage, tools, ...result }: GenerationResult
): void => {
  const usesCompletionModel = ["ghost_text", "title"].includes(generation.trigger);
  const cost = usage?.raw?.cost;

  captureModelCall({
    ...generation,
    ...result,
    baseURL: usesCompletionModel ? completionBaseURL : assistantBaseURL,
    usage: usage && {
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadTokens: usage.inputTokenDetails.cacheReadTokens,
      cost: typeof cost === "number" ? cost : undefined
    },
    properties: { tools: tools?.join(",") }
  });
};

export { captureGeneration };
export type { Generation };
