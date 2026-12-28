import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { config } from "#backend/lib/config";

const MAX_OUTPUT_TOKENS = 16_000;
const MAX_COMPLETION_TOKENS = 100;
const PROVIDER_NAME = "assistant";
// The fastest host that keeps no prompts.
const OPENROUTER_ROUTING = {
  sort: "latency",
  zdr: true,
  data_collection: "deny",
  // In USD per 1M tokens.
  max_price: { prompt: 0.15, completion: 0.6 }
};
// Not found: no host within the price; the others: busy or down.
const UNAVAILABLE_STATUSES = [404, 429, 502, 503];

const fetchWithinPrice: typeof fetch = async (url, init) => {
  const response = await fetch(url, init);

  if (!UNAVAILABLE_STATUSES.includes(response.status) || typeof init?.body !== "string") {
    return response;
  }

  const body = JSON.parse(init.body);

  if (!body.provider?.max_price) return response;

  console.warn("No model host within the price limit", { status: response.status });
  await response.body?.cancel();

  return fetch(url, {
    ...init,
    body: JSON.stringify({ ...body, provider: { ...body.provider, max_price: undefined } })
  });
};
const createProvider = (baseURL: string, apiKey?: string) => {
  return createOpenAICompatible({
    name: PROVIDER_NAME,
    apiKey,
    baseURL,
    includeUsage: true,
    fetch: fetchWithinPrice
  });
};
const getRouting = (baseURL: string) => {
  return new URL(baseURL).hostname === "openrouter.ai" ? { provider: OPENROUTER_ROUTING } : {};
};
const assistantBaseURL = config.ASSISTANT_BASE_URL ?? config.OPENAI_BASE_URL;
const assistantAPIKey = config.ASSISTANT_BASE_URL
  ? config.ASSISTANT_API_KEY
  : config.OPENAI_API_KEY;
const assistantProvider = createProvider(assistantBaseURL, assistantAPIKey);
const assistantModel = assistantProvider(config.ASSISTANT_MODEL ?? config.SEARCH_ASK_MODEL);
const assistantModelOptions = {
  [PROVIDER_NAME]: {
    reasoningEffort: config.ASSISTANT_REASONING_EFFORT,
    // The SDK sends max_tokens, which OpenAI's reasoning models refuse.
    max_completion_tokens: MAX_OUTPUT_TOKENS,
    ...getRouting(assistantBaseURL)
  }
};
const completionBaseURL = config.ASSISTANT_COMPLETION_BASE_URL ?? assistantBaseURL;
const completionProvider = config.ASSISTANT_COMPLETION_BASE_URL
  ? createProvider(completionBaseURL, config.ASSISTANT_COMPLETION_API_KEY)
  : assistantProvider;
const completionModel = config.ASSISTANT_COMPLETION_MODEL
  ? completionProvider(config.ASSISTANT_COMPLETION_MODEL)
  : assistantModel;
const completionModelOptions = {
  [PROVIDER_NAME]: {
    // Other APIs can refuse "none".
    reasoningEffort:
      config.ASSISTANT_COMPLETION_REASONING_EFFORT ??
      (completionBaseURL === config.OPENAI_BASE_URL ? "none" : undefined),
    max_completion_tokens: MAX_COMPLETION_TOKENS,
    ...getRouting(completionBaseURL)
  }
};
const isAssistantConfigured = Boolean(assistantAPIKey);

export {
  assistantBaseURL,
  assistantModel,
  assistantModelOptions,
  completionBaseURL,
  completionModel,
  completionModelOptions,
  isAssistantConfigured
};
