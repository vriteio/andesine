import { createModelFetch, OpenAICompatibleClient } from "@andesine/server/search";
import { config } from "../config";

const openAIClient = new OpenAICompatibleClient({
  apiKey: config.AI_API_KEY,
  baseURL: config.AI_BASE_URL,
  embeddingDimensions: config.SEARCH_EMBEDDING_DIMENSIONS,
  embeddingModel: config.SEARCH_EMBEDDING_MODEL,
  fetch: createModelFetch(config)
});
const createEmbeddings = async (texts: string[]): Promise<number[][]> => {
  if (!config.AI_API_KEY) return [];

  return openAIClient.createEmbeddings(texts);
};

export { createEmbeddings, openAIClient };
