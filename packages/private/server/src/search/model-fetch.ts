interface ModelFetchConfig {
  AI_FALLBACK_MODELS?: string[];
  AI_MAX_INPUT_PRICE?: number;
  AI_MAX_OUTPUT_PRICE?: number;
}

const createModelFetch = (config: ModelFetchConfig): typeof fetch => {
  // The fastest host that keeps no prompts.
  const provider = {
    sort: "latency",
    zdr: true,
    data_collection: "deny",
    max_price: { prompt: config.AI_MAX_INPUT_PRICE, completion: config.AI_MAX_OUTPUT_PRICE }
  };

  return (url, init) => {
    const isOpenRouter = new URL(String(url)).hostname === "openrouter.ai";

    if (!isOpenRouter || typeof init?.body !== "string") return fetch(url, init);

    const body = JSON.parse(init.body);
    // Embeddings of another model would not match the index.
    const models =
      body.messages && config.AI_FALLBACK_MODELS
        ? [body.model, ...config.AI_FALLBACK_MODELS]
        : undefined;

    return fetch(url, { ...init, body: JSON.stringify({ ...body, models, provider }) });
  };
};

export { createModelFetch };
