import { Card, createRef } from "@andesine/components";
import { createMediaQuery } from "@solid-primitives/media";
import { type Component, createEffect, createSignal, on, onCleanup, onMount, Show } from "solid-js";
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
  const md = createMediaQuery("(min-width: 768px)");
  const [cardRef, setCardRef] = createRef<HTMLElement | null>(null);
  const [inputRef, setInputRef] = createRef<HTMLElement | null>(null);
  const [deleting, setDeleting] = createSignal(false);
  const hasMessages = () => prompt.messages().length > 0;
  // Not on mobile, where the keyboard would cover most of the sheet.
  const focusInput = () => md() && inputRef()?.focus({ preventScroll: true });
  const closeOnClickOutside = ({ target }: PointerEvent) => {
    const isInside = target instanceof Node && cardRef()?.contains(target);
    const isInLayer = target instanceof Element && target.closest(LAYER_SELECTOR);
    const isUsed = prompt.running() || prompt.sending() || Boolean(prompt.draft().trim());
    const isOutside = !isInside && !isInLayer;

    // The mobile sheet closes by itself.
    if (md() && isOutside && !isUsed) closePrompt();
  };

  // The field moves below the answer, behind the keyboard.
  createEffect(on(hasMessages, (sent) => sent && !md() && inputRef()?.blur(), { defer: true }));
  onMount(() => {
    // Before others, e.g. a table's menu, which stop the event.
    document.addEventListener("pointerdown", closeOnClickOutside, true);
    onCleanup(() => document.removeEventListener("pointerdown", closeOnClickOutside, true));
  });

  return (
    <ConversationContext.Provider value={prompt}>
      <Card
        ref={setCardRef}
        class="flex flex-col gap-1 rounded-2xl bg-base-0 p-1 max-md:min-h-0 max-md:flex-1 max-md:!border-0 max-md:!bg-transparent max-md:!p-0 max-md:!shadow-none"
        shade
      >
        <Show when={hasMessages()}>
          <div class="flex min-h-7 items-center pl-1">
            <ConversationTitle />
          </div>
          {/* Reversed, so it stays at the end as the answer grows. */}
          <div
            role="region"
            aria-label="Conversation"
            aria-busy={prompt.running()}
            class="flex max-h-[min(40dvh,24rem)] max-md:max-h-none max-md:min-h-0 max-md:flex-1 flex-col-reverse overflow-y-auto scrollbar-sheet px-2 pb-2"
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
