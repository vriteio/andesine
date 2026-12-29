import { type StepResult, type ToolSet } from "ai";
import { captureModelCall, type ModelCall, type ModelContent } from "#backend/lib/analytics";

interface Generation extends Pick<ModelCall, "workspaceID" | "traceID" | "sessionID" | "model"> {
  userID: string;
  trigger:
    | "mention"
    | "follow_up"
    | "conversation"
    | "ghost_text"
    | "notes"
    | "summary"
    | "title"
    | "answer_check"
    | "follow_up_check";
}
interface GenerationResult extends Pick<ModelCall, "latency" | "isError"> {
  step?: GeneratedStep;
}

type GeneratedStep = Pick<
  StepResult<ToolSet>,
  "request" | "response" | "text" | "toolCalls" | "usage"
>;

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
  const usage = step?.usage;
  const cost = usage?.raw?.cost;
  // These are frequent and hold what members write.
  const hasContent = !["ghost_text", "follow_up_check"].includes(generation.trigger);

  captureModelCall({
    ...generation,
    ...result,
    // A fallback can answer instead.
    model: step?.response.modelId ?? generation.model,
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
