import type { Theme } from "@andesine/contracts/entities";
import { config } from "#web/lib/api";

const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Applies the theme and stores it in the cookie that the HTML head script reads before the first paint. */
const applyTheme = (theme: Theme): void => {
  const dark =
    theme === "auto" ? matchMedia("(prefers-color-scheme: dark)").matches : theme === "dark";
  const domain = config.PUBLIC_COOKIE_DOMAIN ? `; domain=${config.PUBLIC_COOKIE_DOMAIN}` : "";
  const secure = config.PUBLIC_SECURE ? "; secure" : "";

  document.cookie = `theme=${theme}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax${domain}${secure}`;
  document.documentElement.classList.toggle("dark", dark);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#0e0e0e" : "#f9fafb");
};

export { applyTheme };
