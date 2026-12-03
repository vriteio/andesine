import { configSchema } from "#backend/lib/config-schema";

const baseConfig = configSchema.parse(
  // Empty values count as unset, so defaults apply.
  Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ""))
);
const HTTP_PROTOCOL = baseConfig.PUBLIC_SECURE ? "https" : "http";
const config = {
  ...baseConfig,
  PUBLIC_API_URL: `${HTTP_PROTOCOL}://${baseConfig.PUBLIC_API_HOST}`,
  PUBLIC_APP_URL: `${HTTP_PROTOCOL}://${baseConfig.PUBLIC_APP_HOST}`
};

export { config };
