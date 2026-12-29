import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createModelFetch } from "@andesine/server/search";
import { config } from "#backend/lib/config";

const MAX_OUTPUT_TOKENS = 16_000;
const MAX_COMPLETION_TOKENS = 100;
const PROVIDER_NAME = "assistant";

const provider = createOpenAICompatible({
  name: PROVIDER_NAME,
  apiKey: config.AI_API_KEY,
  baseURL: config.AI_BASE_URL,
  includeUsage: true,
  fetch: createModelFetch(config)
});
const assistantModelName = config.ASSISTANT_MODEL ?? config.SEARCH_ASK_MODEL;
const assistantModel = provider(assistantModelName);
const assistantModelOptions = {
  [PROVIDER_NAME]: {
    reasoningEffort: config.ASSISTANT_REASONING_EFFORT,
    // The SDK sends max_tokens, which OpenAI's reasoning models refuse.
    max_completion_tokens: MAX_OUTPUT_TOKENS
  }
};
const completionModel = provider(config.ASSISTANT_COMPLETION_MODEL ?? assistantModelName);
const completionModelOptions = {
  [PROVIDER_NAME]: {
    reasoningEffort: config.ASSISTANT_COMPLETION_REASONING_EFFORT,
    max_completion_tokens: MAX_COMPLETION_TOKENS
  }
};
const isAssistantConfigured = Boolean(config.AI_API_KEY);

export {
  assistantModel,
  assistantModelOptions,
  completionModel,
  completionModelOptions,
  isAssistantConfigured
};
