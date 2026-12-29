import * as z from "zod";

const url = z.preprocess((value) => {
  if (typeof value !== "string") return value;

  return value.replace(/\/+$/, "");
}, z.url());
const searchConfigSchema = z.object({
  TYPESENSE_URL: url.describe("Typesense API URL"),
  TYPESENSE_API_KEY: z.string().min(1).describe("Typesense API key"),
  AI_API_KEY: z
    .string()
    .min(1)
    .optional()
    .describe("OpenAI-compatible API key; semantic search and AI features are off without it"),
  AI_BASE_URL: url
    .default("https://openrouter.ai/api/v1")
    .describe("OpenAI-compatible API base URL"),
  AI_FALLBACK_MODELS: z
    .string()
    .transform((value) => value.split(",").map((model) => model.trim()))
    .pipe(z.array(z.string().min(1)))
    .optional()
    .describe("OpenRouter models to try in order when a model fails, comma-separated"),
  AI_MAX_INPUT_PRICE: z.coerce
    .number()
    .positive()
    .optional()
    .describe("Highest input price on OpenRouter, in USD per 1M tokens"),
  AI_MAX_OUTPUT_PRICE: z.coerce
    .number()
    .positive()
    .optional()
    .describe("Highest output price on OpenRouter, in USD per 1M tokens"),
  SEARCH_EMBEDDING_MODEL: z
    .string()
    .min(1)
    .default("text-embedding-3-small")
    .describe("OpenAI-compatible embedding model"),
  SEARCH_EMBEDDING_DIMENSIONS: z.coerce
    .number()
    .int()
    .min(1)
    .default(1536)
    .describe("Number of dimensions returned by the embedding model"),
  ASSET_ANALYSIS_MODEL: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Vision model for image analysis; defaults to SEARCH_ASK_MODEL"),
  ASSET_ANALYSIS_REASONING_EFFORT: z
    .enum(["none", "minimal", "low", "medium", "high", "xhigh", "max"])
    .default("low")
    .describe("Reasoning effort of image analysis"),
  SEARCH_ASK_MODEL: z
    .string()
    .min(1)
    .default("deepseek/deepseek-v4.1-flash-1214")
    .describe("OpenAI-compatible model used by Ask AI"),
  SEARCH_ASK_REASONING_EFFORT: z
    .enum(["none", "minimal", "low", "medium", "high", "xhigh", "max"])
    .default("none")
    .describe("Reasoning effort used by Ask AI")
});

export { searchConfigSchema };
