import { type StepResult, type ToolSet } from "ai";
import { captureModelCall, type ModelCall, type ModelContent } from "#backend/lib/analytics";
import { assistantBaseURL, completionBaseURL } from "./model";

interface Generation extends Pick<ModelCall, "workspaceID" | "traceID" | "sessionID" | "model"> {
  userID: string;
  trigger:
    "mention" | "conversation" | "ghost_text" | "notes" | "summary" | "title" | "answer_check";
}
interface GenerationResult extends Pick<ModelCall, "latency" | "isError"> {
  step?: GeneratedStep;
}

type GeneratedStep = Pick<StepResult<ToolSet>, "request" | "text" | "toolCalls" | "usage">;

// The API's format, which PostHog shows as messages.
const getContent = ({ request, text, toolCalls }: GeneratedStep): ModelContent => {
  const body = typeof request.body === "string" ? JSON.parse(request.body) : request.body;
  const calls = toolCalls.map(({ toolCallId, toolName, input }) => ({
    type: "function",
    id: toolCallId,
    function: { name: toolName, arguments: input }
  }));

  return {
    input: body?.messages,
    output: [{ role: "assistant", content: [...(text ? [{ type: "text", text }] : []), ...calls] }],
    tools: body?.tools
  };
};
const captureGeneration = (generation: Generation, { step, ...result }: GenerationResult): void => {
  const usesCompletionModel = ["ghost_text", "title"].includes(generation.trigger);
  const usage = step?.usage;
  const cost = usage?.raw?.cost;
  // Text suggestions are frequent and hold what a member is writing.
  const hasContent = generation.trigger !== "ghost_text";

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
    content: step && hasContent ? getContent(step) : undefined,
    properties: { tools: step?.toolCalls.map(({ toolName }) => toolName).join(",") }
  });
};

export { captureGeneration };
export type { Generation };
