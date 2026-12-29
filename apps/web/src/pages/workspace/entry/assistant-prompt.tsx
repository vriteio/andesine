import { Card, createRef } from "@andesine/components";
import { type Component, createSignal, onCleanup, onMount, Show } from "solid-js";
import { ConversationContext } from "#web/context/conversation";
import { usePalette } from "#web/context/palette";
import {
  Conversation,
  ConversationTitle,
  DeleteConversationDialog
} from "../search-dialog/conversation";
import { AssistantPromptField } from "./assistant-prompt-field";

const LAYER_SELECTOR = "[role='menu'], [data-mobile-sheet-backdrop], [data-scope='dialog']";

const AssistantPrompt: Component = () => {
  const { prompt, closePrompt } = usePalette();
  const [cardRef, setCardRef] = createRef<HTMLElement | null>(null);
  const [inputRef, setInputRef] = createRef<HTMLElement | null>(null);
  const [deleting, setDeleting] = createSignal(false);
  const hasMessages = () => prompt.messages().length > 0;
  const focusInput = () => inputRef()?.focus({ preventScroll: true });
  const closeOnClickOutside = ({ target }: PointerEvent) => {
    const isInside = target instanceof Node && cardRef()?.contains(target);
    const isInLayer = target instanceof Element && target.closest(LAYER_SELECTOR);
    const isUsed = prompt.running() || prompt.sending() || Boolean(prompt.draft().trim());

    if (!isInside && !isInLayer && !isUsed) closePrompt();
  };

  onMount(() => {
    // Before others, e.g. a table's menu, which stop the event.
    document.addEventListener("pointerdown", closeOnClickOutside, true);
    onCleanup(() => document.removeEventListener("pointerdown", closeOnClickOutside, true));
  });

  return (
    <ConversationContext.Provider value={prompt}>
      <Card ref={setCardRef} class="flex flex-col gap-1 rounded-2xl bg-base-0 p-1" shade>
        <Show when={hasMessages()}>
          <div class="flex min-h-7 items-center pl-1">
            <ConversationTitle />
          </div>
          {/* Reversed, so it stays at the end as the answer grows. */}
          <div
            role="region"
            aria-label="Conversation"
            aria-busy={prompt.running()}
            class="flex max-h-[min(40dvh,24rem)] flex-col-reverse overflow-y-auto scrollbar-sheet px-2 pb-2"
          >
            <Conversation
              startNew={() => {
                prompt.start();
                focusInput();
              }}
              delete={() => setDeleting(true)}
            />
          </div>
        </Show>
        <AssistantPromptField
          ref={(input) => {
            setInputRef(input);
            focusInput();
          }}
          focus={focusInput}
        />
        <DeleteConversationDialog opened={deleting()} close={() => setDeleting(false)} />
      </Card>
    </ConversationContext.Provider>
  );
};

export { AssistantPrompt };
