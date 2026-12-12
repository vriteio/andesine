import type { PostHog } from "posthog-js";
import { type Component, onMount } from "solid-js";

const POSTHOG_KEY = import.meta.env.PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST = import.meta.env.PUBLIC_POSTHOG_HOST;
const ANALYTICS_ENABLED = Boolean(POSTHOG_KEY && POSTHOG_HOST);
const PERSISTENCE_KEY = `ph_${POSTHOG_KEY}_posthog`;

let client: PostHog | undefined;

// Signed-in users agreed to the privacy policy at registration, as in the app; others are cookieless.
const isIdentified = (): boolean => {
  try {
    const persisted = JSON.parse(localStorage.getItem(PERSISTENCE_KEY) ?? "{}");

    return persisted.$user_state === "identified";
  } catch {
    return false;
  }
};
// Loaded on mount, so the library stays out of the page's first load.
const loadPostHog = async (): Promise<PostHog> => (await import("posthog-js")).posthog;
// As the app's `captureEvent`; events before PostHog loads are dropped.
const captureEvent = (event: string, properties?: Record<string, string>): void => {
  client?.capture(event, properties);
};
const Analytics: Component = () => {
  onMount(async () => {
    if (!ANALYTICS_ENABLED) return;

    const posthog = await loadPostHog();
    const identified = isIdentified();

    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      // The host can be a relay path, e.g. `/relay`; links still open PostHog.
      ui_host: "https://us.posthog.com",
      advanced_disable_feature_flags: true,
      // View transitions change pages through the History API.
      capture_pageview: "history_change",
      cross_subdomain_cookie: true,
      opt_in_site_apps: true,
      capture_heatmaps: identified,
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: ".ProseMirror"
      }
      // Cookieless mode would clear a signed-in user's identity, which the app shares.
    });

    if (!posthog.has_opted_in_capturing()) posthog.opt_in_capturing();

    client = posthog;
  });

  return null;
};

export { Analytics, captureEvent };
