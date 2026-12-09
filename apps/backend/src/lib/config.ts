import { configSchema } from "#backend/lib/config-schema";

const baseConfig = configSchema.parse(
  // Empty values count as unset, so defaults apply.
  Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ""))
);
const HTTP_PROTOCOL = baseConfig.PUBLIC_SECURE ? "https" : "http";
const PUBLIC_APP_URL = `${HTTP_PROTOCOL}://${baseConfig.PUBLIC_APP_HOST}`;
const config = {
  ...baseConfig,
  PUBLIC_API_URL: `${HTTP_PROTOCOL}://${baseConfig.PUBLIC_API_HOST}`,
  PUBLIC_APP_URL,
  // Origins that sign users in: the app, and the landing page when served apart from it.
  APP_ORIGINS: baseConfig.LANDING_ORIGIN
    ? [PUBLIC_APP_URL, baseConfig.LANDING_ORIGIN]
    : [PUBLIC_APP_URL]
};

export { config };
