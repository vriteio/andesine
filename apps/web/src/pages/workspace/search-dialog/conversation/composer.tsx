import { IconButton, Tooltip } from "@andesine/components";
import type { AssistantMessage } from "@andesine/contracts/entities";
import { PromptEditor } from "@andesine/editor/prompt";
import clsx from "clsx";
import { type Component, Show } from "solid-js";
import { useConversation } from "#web/context/conversation";
import { ASSISTANT_PROFILE } from "#web/lib/data/people";
import { createEditorPeople } from "../../editor/people";
import { useItemLinks, useReferenceSearch } from "./use-item-links";
import { useSendRequest } from "./use-send-request";

interface ComposerProps {
  ref?(element: HTMLElement): void;
  bare?: boolean;
  placeholder?: string;
  suggestion?: string;
  onSend?(): void;
}

const MAX_LENGTH = 5000;
const STATUS_LABELS: Record<AssistantMessage["state"], string> = {
  running: "is working",
  done: "answered",
  failed: "couldn't finish",
  limited: "reached the monthly limit",
  stopped: "stopped"
};

const Composer: Component<ComposerProps> = (props) => {
  const conversation = useConversation();
  const sendRequest = useSendRequest();
  const people = createEditorPeople();
  const search = useReferenceSearch();
  const { getLinkItem } = useItemLinks();
  const placeholder = () => {
    if (props.placeholder) return props.placeholder;
    if (conversation.running()) return "Queue the next message";

    return conversation.messages().length
      ? "Ask for something else"
      : `Ask ${ASSISTANT_PROFILE.name}`;
  };
  const isEmpty = () => !conversation.draft().trim();
  const extraLength = () => {
    const queuedLength = conversation.queued()?.content.length ?? 0;

    return queuedLength + conversation.draft().trim().length - MAX_LENGTH;
  };
  const canSend = () => !isEmpty() && extraLength() <= 0 && !conversation.sending();
  const status = () => {
    const state = conversation.messages().at(-1)?.state;

    if (!state) return "";

    if (conversation.queued()) {
      return `${ASSISTANT_PROFILE.name} is working, your message is queued`;
    }

    return `${ASSISTANT_PROFILE.name} ${STATUS_LABELS[state]}`;
  };
  const send = () => {
    if (!canSend()) return;

    props.onSend?.();
    sendRequest(conversation.draft().trim());
  };

  return (
    <div
      class={clsx(
        "ph-no-capture flex min-w-0 flex-1 flex-col gap-0.5 p-1",
        !props.bare &&
          "rounded-xl shadow-md shadow-gray-900/8 outline outline-1 -outline-offset-1 outline-base-200 focus-within:bg-base-100 dark:shadow-black/40",
        !props.bare && (conversation.inline ? "bg-base-50" : "bg-base-50 md:bg-base-0")
      )}
    >
      {/* Outside the conversation, which is busy during an answer and would stay silent. */}
      <div class="sr-only" role="status">
        {status()}
      </div>
      <Show when={extraLength() > 0}>
        <span class="px-1.5 text-xs text-red-500" role="status">
          {`${extraLength()} characters too long`}
        </span>
      </Show>
      <div class="flex items-end gap-1">
        <PromptEditor
          ref={(element) => props.ref?.(element)}
          class="min-w-0 flex-1 px-1.5 py-0.5 text-base leading-6"
          value={conversation.draft()}
          setValue={conversation.setDraft}
          label={`Ask ${ASSISTANT_PROFILE.name}`}
          placeholder={placeholder()}
          suggestion={props.suggestion}
          people={people}
          items={{ get: getLinkItem, search }}
          onSubmit={send}
        />
        <Show when={conversation.running()}>
          <Tooltip content="Stop" fixed>
            <IconButton
              class="@hover:bg-base-200"
              icon="i-lucide:square"
              variant="ghost"
              text="base"
              aria-label="Stop"
              onClick={conversation.stop}
            />
          </Tooltip>
        </Show>
        <Show when={!conversation.running() || !isEmpty()}>
          <Tooltip content={conversation.running() ? "Queue" : "Send"} fixed>
            <IconButton
              class="@hover:bg-base-200"
              icon="i-lucide:arrow-up"
              variant="ghost"
              text="base"
              aria-label={conversation.running() ? "Queue" : "Send"}
              loading={conversation.sending()}
              disabled={!canSend()}
              onClick={send}
            />
          </Tooltip>
        </Show>
      </div>
    </div>
  );
};

export { Composer };
