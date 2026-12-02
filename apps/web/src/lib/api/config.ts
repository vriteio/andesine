const WS_PROTOCOL = import.meta.env.PUBLIC_SECURE === "true" ? "wss" : "ws";
const HTTP_PROTOCOL = import.meta.env.PUBLIC_SECURE === "true" ? "https" : "http";
const PRICE_PER_SEAT_USD = 12;
const PRICE_PER_GUEST_SEAT_USD = 6;
const config = {
  PUBLIC_API_HOST: import.meta.env.PUBLIC_API_HOST,
  PUBLIC_APP_HOST: import.meta.env.PUBLIC_APP_HOST,
  PUBLIC_COOKIE_DOMAIN: import.meta.env.PUBLIC_COOKIE_DOMAIN,
  PUBLIC_SECURE: import.meta.env.PUBLIC_SECURE === "true",
  PUBLIC_EXTENSIONS_ENABLED: import.meta.env.PUBLIC_EXTENSIONS_ENABLED === "true",
  PUBLIC_GOOGLE_AUTH_ENABLED: import.meta.env.PUBLIC_GOOGLE_AUTH_ENABLED === "true",
  PUBLIC_GITHUB_AUTH_ENABLED: import.meta.env.PUBLIC_GITHUB_AUTH_ENABLED === "true",
  PUBLIC_POSTHOG_KEY: import.meta.env.PUBLIC_POSTHOG_KEY,
  PUBLIC_POSTHOG_HOST: import.meta.env.PUBLIC_POSTHOG_HOST,
  PUBLIC_API_URL: `${HTTP_PROTOCOL}://${import.meta.env.PUBLIC_API_HOST}`,
  PUBLIC_WS_API_URL: `${WS_PROTOCOL}://${import.meta.env.PUBLIC_API_HOST}`,
  PUBLIC_APP_URL: `${HTTP_PROTOCOL}://${import.meta.env.PUBLIC_APP_HOST}`,
  PRICE_PER_SEAT_USD,
  PRICE_PER_GUEST_SEAT_USD
};

export { config };
