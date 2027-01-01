import type { EditorGhostText } from "@andesine/editor";
import type { useAssistant } from "#web/context/assistant";
import type { useNotify } from "#web/context/notifications";
import { captureEvent } from "#web/lib/analytics";
import { client } from "#web/lib/api";
import type { useTextSuggestionsSetting } from "#web/lib/data/text-suggestions";

const createGhostText = (
  entryID: string,
  notify: ReturnType<typeof useNotify>,
  { textSuggestions, textSuggestionsMutation }: ReturnType<typeof useTextSuggestionsSetting>,
  { checklist, completeStep }: ReturnType<typeof useAssistant>
): EditorGhostText => ({
  get acceptKey() {
    const isNew = checklist().some(({ step, done }) => step === "accept_suggestion" && !done);
    const isDesktop = window.matchMedia("(min-width: 768px)").matches;

    if (!isNew) return undefined;

    return isDesktop ? "Tab" : "Swipe right";
  },
  async prepare(outline) {
    if (textSuggestions()) await client.assistant.prepareCompletion({ ...outline, entryID });
  },
  async *complete(input, signal) {
    if (!textSuggestions()) return;

    yield* await client.assistant.complete({ ...input, entryID }, { signal });
  },
  track: (event, properties) => {
    if (event === "accepted") completeStep("accept_suggestion");

    captureEvent(`assistant_prompt_${event}`, { surface: "ghost_text", ...properties });
  },
  turnOff() {
    textSuggestionsMutation.mutate(false, {
      onSuccess: () => {
        notify({
          type: "success",
          text: "Text suggestions are off",
          description: "Turn them on again in your personal settings"
        });
      }
    });
  }
});

export { createGhostText };
