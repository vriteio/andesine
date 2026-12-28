import type { EditorGhostText } from "@andesine/editor";
import type { useNotify } from "#web/context/notifications";
import { captureEvent } from "#web/lib/analytics";
import { client } from "#web/lib/api";
import { isAutocompleteEnabled, setAutocompleteEnabled } from "#web/lib/autocomplete";

const createGhostText = (
  entryID: string,
  notify: ReturnType<typeof useNotify>
): EditorGhostText => ({
  async prepare(outline) {
    if (isAutocompleteEnabled()) await client.assistant.prepareCompletion({ ...outline, entryID });
  },
  async *complete(input, signal) {
    if (!isAutocompleteEnabled()) return;

    yield* await client.assistant.complete({ ...input, entryID }, { signal });
  },
  track: (event, properties) => {
    captureEvent(`assistant_prompt_${event}`, { surface: "ghost_text", ...properties });
  },
  turnOff() {
    setAutocompleteEnabled(false);
    notify({
      type: "success",
      text: "Text suggestions are off",
      description: "Turn them on again in your personal settings"
    });
  }
});

export { createGhostText };
