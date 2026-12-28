import { createSignal } from "solid-js";
import { getRequestEvent } from "solid-js/web";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const OFF_COOKIE = "autocomplete=off";
// Only the browser sets it.
const [choice, setChoice] = createSignal<boolean>();

const isAutocompleteEnabled = (): boolean => {
  const event = getRequestEvent();
  const cookies = event ? (event.request.headers.get("cookie") ?? "") : document.cookie;

  return choice() ?? !cookies.split("; ").includes(OFF_COOKIE);
};
const setAutocompleteEnabled = (enabled: boolean): void => {
  setChoice(enabled);
  document.cookie = `${OFF_COOKIE}; path=/; max-age=${enabled ? 0 : COOKIE_MAX_AGE}; SameSite=Lax`;
};

export { isAutocompleteEnabled, setAutocompleteEnabled };
