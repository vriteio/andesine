import { createRef } from "@andesine/components";
import { createAsync } from "@solidjs/router";
import { type Component, createEffect, createMemo, createSignal, on, Show } from "solid-js";
import { useAssistant } from "#web/context/assistant";
import { useConversation } from "#web/context/conversation";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import { conversationsQuery, savedCommandsQuery } from "#web/lib/data";
import { ASSISTANT_PROFILE } from "#web/lib/data/people";
import { matchesQuery, type PaletteOption } from "../search-dialog/commands";
import { Composer } from "../search-dialog/conversation/composer";
import { useSendRequest } from "../search-dialog/conversation/use-send-request";
import { PaletteItems, toConversationOption } from "../search-dialog/palette-items";
import { SearchResultNotice } from "../search-dialog/search/results";

interface AssistantPromptFieldProps {
  ref(input: HTMLElement): void;
  focus(): void;
}
interface PromptItem extends PaletteOption {
  select(): void | Promise<void>;
}

const RECENT_WINDOW = 24 * 60 * 60 * 1000;
const MAX_CONVERSATIONS = 3;
const MAX_COMMANDS = 3;

const AssistantPromptField: Component<AssistantPromptFieldProps> = (props) => {
  const assistant = useAssistant();
  const conversation = useConversation();
  const { openEntryID, continuePrompt } = usePalette();
  const { workspaceID } = useWorkspace();
  const sendRequest = useSendRequest();
  const [inputRef, setInputRef] = createRef<HTMLElement | null>(null);
  const [selectedByKey, setSelectedByKey] = createRef(false);
  const [selectedIndex, setSelectedIndex] = createSignal(-1);
  const conversations = createAsync(() => conversationsQuery(workspaceID()), { initialValue: [] });
  const savedCommands = createAsync(() => savedCommandsQuery(workspaceID()), { initialValue: [] });
  const hasMessages = () => conversation.messages().length > 0;
  const conversationItems = createMemo((): PromptItem[] => {
    const entryID = openEntryID();

    if (!entryID) return [];

    return conversations.latest
      .filter(({ entryIDs, updatedAt }) => {
        return entryIDs.includes(entryID) && Date.now() - Date.parse(updatedAt) < RECENT_WINDOW;
      })
      .map((item) => ({
        ...toConversationOption(item),
        select: async () => {
          conversation.setDraft("");
          await continuePrompt(item.id);
          props.focus();
        }
      }));
  });
  const commandItems = createMemo((): PromptItem[] => {
    return savedCommands.latest.map(({ name, request }, index) => ({
      id: `saved-command-${index}`,
      label: name,
      icon: "i-lucide:square-chevron-right",
      group: "Commands",
      select: () => {
        sendRequest(request);
        props.focus();
      }
    }));
  });
  const items = createMemo((): PromptItem[] => {
    const query = conversation.draft().trim();
    const search = (options: PromptItem[], limit: number) => {
      return options.filter((option) => !query || matchesQuery(option, query)).slice(0, limit);
    };

    if (hasMessages()) return [];

    return [
      ...search(conversationItems(), MAX_CONVERSATIONS),
      ...search(commandItems(), MAX_COMMANDS)
    ];
  });
  const select = (index: number, byKey: boolean) => {
    setSelectedByKey(byKey);
    setSelectedIndex(index);
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    const count = items().length;
    const index = selectedIndex();
    const isArrow = event.key === "ArrowDown" || event.key === "ArrowUp";
    const isSelect = event.key === "Enter" && index >= 0 && selectedByKey();

    if (!count || event.isComposing || !(isArrow || isSelect)) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    if (isSelect) void items()[index].select();
    else if (event.key === "ArrowDown") select((index + 1) % count, true);
    else select(index <= 0 ? count - 1 : index - 1, true);
  };

  createEffect(on(items, () => select(-1, false)));
  createEffect(() => {
    const index = selectedIndex();

    if (index < 0) inputRef()?.removeAttribute("aria-activedescendant");
    else inputRef()?.setAttribute("aria-activedescendant", `workspace-search-result-${index}`);
  });

  return (
    <>
      {/* Stays mounted as the first request is sent, so it keeps the focus. */}
      <div class="flex items-start gap-0.5">
        <Show when={!hasMessages()}>
          <div class="i-andesine:ande ml-2 mt-2 h-5 w-5 shrink-0 bg-gradient-to-tr" />
        </Show>
        <Composer
          ref={(input) => {
            setInputRef(input);
            input.addEventListener("keydown", handleKeyDown, true);
            props.ref(input);
          }}
          bare={!hasMessages()}
          placeholder={hasMessages() ? undefined : `Ask ${ASSISTANT_PROFILE.name} to write or edit`}
          suggestion={hasMessages() ? undefined : assistant.suggestedRequest()}
        />
      </div>
      <Show
        when={items().length > 0}
        fallback={
          <Show when={!hasMessages()}>
            {/* The mobile sheet keeps its height without items. */}
            <div class="select-none px-1 pb-1 md:hidden">
              <SearchResultNotice
                icon="i-lucide:message-square-text"
                label="Ask in your own words"
                sublabel={`${ASSISTANT_PROFILE.name} can write, edit and answer questions here`}
              />
            </div>
          </Show>
        }
      >
        <div
          role="listbox"
          aria-label="Conversations and commands"
          class="ph-no-capture flex flex-col gap-px px-1 pb-1"
        >
          <PaletteItems
            items={items()}
            firstIndex={0}
            selectedIndex={selectedIndex()}
            setSelectedIndex={(index) => select(index, false)}
            onSelect={(index) => items()[index].select()}
          />
        </div>
      </Show>
    </>
  );
};

export { AssistantPromptField };
