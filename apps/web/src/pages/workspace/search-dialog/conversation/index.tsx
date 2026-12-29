import {
  DropdownArea,
  DropdownMenu,
  IconButton,
  type MenuItem,
  Tooltip
} from "@andesine/components";
import { PromptText, toPlainPrompt } from "@andesine/editor/prompt";
import { createAsync } from "@solidjs/router";
import clsx from "clsx";
import {
  type Component,
  createMemo,
  createSignal,
  For,
  type JSX,
  type ParentComponent,
  Show
} from "solid-js";
import { ActionConfirmationDialog } from "#web/components/action-confirmation-dialog";
import { TimeAgo } from "#web/components/time-ago";
import { useClipboard } from "#web/context/clipboard";
import { useConversation } from "#web/context/conversation";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import { conversationsQuery } from "#web/lib/data";
import { setRevealedCollection } from "../../side-panel/explorer/explorer-view";
import { useOpenPage } from "../commands/use-open-page";
import { removeCitations } from "./citations";
import { MESSAGE_ACTIONS_CLASS, Result, splitReplies } from "./result";
import { createPendingTurn, getTurns, type Turn } from "./turns";
import { useItemLinks } from "./use-item-links";
import { useSendRequest } from "./use-send-request";

interface MenuAreaProps {
  title: string;
  items: Array<MenuItem[]>;
  menuMount?: HTMLElement;
}
interface RequestTextProps {
  content: string;
  open(id: string): void;
}
interface TurnItemProps {
  turn: Turn;
  isLast: boolean;
  menuItems: MenuItem[];
  menuMount?: HTMLElement;
  openItem(path: string): void;
}
interface DeleteConversationDialogProps {
  opened: boolean;
  close(): void;
}
interface ConversationProps {
  menuMount?: HTMLElement;
  startNew(): void;
  delete(): void;
}

const REWIND_MENU_CLASS = "md:w-60";

const opensMenu = (event: PointerEvent | MouseEvent): boolean => {
  const isTouch = "pointerType" in event && event.pointerType === "touch";
  const isLink = event.target instanceof Element && event.target.closest("a[href]");

  return !isTouch && !isLink;
};
const MenuArea: ParentComponent<MenuAreaProps> = (props) => (
  <DropdownArea enabled={opensMenu}>
    {props.children}
    <DropdownMenu
      class="absolute"
      title={props.title}
      items={props.items}
      portalMount={props.menuMount}
    />
  </DropdownArea>
);

const ConversationTitle: Component = () => {
  const conversation = useConversation();
  const { workspaceID } = useWorkspace();
  const conversations = createAsync(() => conversationsQuery(workspaceID()), { initialValue: [] });
  const title = () => {
    const [first] = conversation.messages();
    const request = first?.content ?? conversation.pending();

    return (
      conversations.latest.find(({ id }) => id === first?.conversationID)?.title ??
      (request && toPlainPrompt(request)) ??
      "New conversation"
    );
  };

  return (
    <span class="ph-no-capture min-w-0 flex-1 truncate px-1 text-sm font-medium text-base-700">
      {title()}
    </span>
  );
};
const RequestText: Component<RequestTextProps> = (props) => {
  const { getLinkID, getLinkItem } = useItemLinks();

  return (
    <p class="max-w-9/10 whitespace-pre-wrap break-words rounded-lg bg-base-100 px-2 py-1 text-base">
      <PromptText
        content={props.content}
        getItem={getLinkItem}
        open={(href) => props.open(getLinkID(href)!)}
      />
    </p>
  );
};
const TurnItem: Component<TurnItemProps> = (props) => {
  const sendRequest = useSendRequest();
  const conversation = useConversation();
  const { copyText } = useClipboard();
  const [rewindOpened, setRewindOpened] = createSignal(false);
  const request = () => props.turn.request;
  const answer = () => props.turn.answer;
  const isBusy = () => conversation.running() || conversation.sending();
  const rewindItems: Array<MenuItem | (() => JSX.Element)> = [
    () => (
      <p class="px-1 py-0.5 text-sm text-base-500">
        This removes the messages from here on. Changes to entries stay.
      </p>
    ),
    {
      label: "Rewind",
      icon: "i-lucide:undo-2",
      color: "danger",
      onClick: () => conversation.rewind(request())
    }
  ];
  const requestItems = (): MenuItem[] => [
    { label: "Copy", icon: "i-lucide:copy", onClick: () => copyText(request().content) },
    ...(isBusy()
      ? []
      : [
          {
            label: "Rewind to here",
            icon: "i-lucide:undo-2",
            items: rewindItems,
            subMenuClass: REWIND_MENU_CLASS
          }
        ])
  ];
  const answerItems = (): MenuItem[] => {
    const { state, content } = answer();
    const text = removeCitations(splitReplies(content).text);
    const isAnswered = state !== "failed" && state !== "limited";
    const items: MenuItem[] = [];

    if (state === "running") return items;

    if (text && isAnswered) {
      items.push({ label: "Copy", icon: "i-lucide:copy", onClick: () => copyText(text) });
    }

    if (props.isLast) {
      items.push({
        label: "Try again",
        icon: "i-lucide:refresh-cw",
        disabled: conversation.sending(),
        onClick: retry
      });
    }

    return items;
  };
  const toMenu = (items: MenuItem[]) => {
    return items.length ? [items, props.menuItems] : [props.menuItems];
  };
  const update = (content: string) => {
    sendRequest(content, request().context ?? {});
  };
  const retry = () => update(request().content);

  return (
    <section class="flex min-w-0 flex-col gap-2">
      <div class="group/message flex flex-col items-end gap-0.5">
        <MenuArea title="Message" items={toMenu(requestItems())} menuMount={props.menuMount}>
          <RequestText content={request().content} open={props.openItem} />
        </MenuArea>
        <div class={clsx("flex items-center gap-0.5", !rewindOpened() && MESSAGE_ACTIONS_CLASS)}>
          <TimeAgo class="mr-1 text-sm text-base-400 cursor-default" date={request().createdAt} />
          <Tooltip content="Copy" fixed>
            <IconButton
              icon="i-lucide:copy"
              size="small"
              variant="ghost"
              text="soft"
              aria-label="Copy"
              onClick={() => copyText(request().content)}
            />
          </Tooltip>
          <Show when={!isBusy()}>
            <DropdownMenu
              title="Rewind to here"
              items={rewindItems}
              opensOnContextMenu={false}
              setOpened={setRewindOpened}
              cardProps={{ class: REWIND_MENU_CLASS }}
              portalMount={props.menuMount}
              trigger={() => (
                <Tooltip content="Rewind to here" fixed enabled={!rewindOpened()}>
                  <IconButton
                    icon="i-lucide:undo-2"
                    size="small"
                    variant="ghost"
                    text="soft"
                    aria-label="Rewind to here"
                  />
                </Tooltip>
              )}
            />
          </Show>
        </div>
      </div>
      <MenuArea title="Message" items={toMenu(answerItems())} menuMount={props.menuMount}>
        <Result
          message={answer()}
          isLast={props.isLast}
          update={update}
          retry={retry}
          openItem={props.openItem}
        />
      </MenuArea>
    </section>
  );
};
const DeleteConversationDialog: Component<DeleteConversationDialogProps> = (props) => {
  const conversation = useConversation();
  const [deleting, setDeleting] = createSignal(false);

  return (
    // Its Escape closes only the dialog.
    <div class="contents" onKeyDown={(event) => event.stopPropagation()}>
      <ActionConfirmationDialog
        opened={props.opened}
        title="Delete conversation?"
        description="This conversation will be removed for good. Changes to entries stay."
        affected={[]}
        warning="This can't be undone."
        action={{
          color: "danger",
          label: "Delete",
          loading: deleting(),
          onClick: async () => {
            setDeleting(true);
            await conversation.deleteConversation();
            setDeleting(false);
            props.close();
          }
        }}
        onClose={() => props.close()}
      />
    </div>
  );
};
/** Session recordings leave it out. */
const Conversation: Component<ConversationProps> = (props) => {
  const openPage = useOpenPage();
  const palette = usePalette();
  const conversation = useConversation();
  const { currentEntryID } = useWorkspace();
  const turns = createMemo(() => {
    const messages = conversation.messages();
    const pending = conversation.pending();

    return pending && !messages.length ? [createPendingTurn(pending)] : getTurns(messages);
  });
  // IDs keep the state of each turn while its answer changes.
  const turnIDs = createMemo(() => turns().map(({ id }) => id));
  const openItem = (path: string) => {
    if (path.startsWith("coll_")) {
      palette.close();
      setRevealedCollection({ collectionID: path, entryID: currentEntryID() });

      return;
    }

    openPage(path);
    palette.close();
  };
  const menuItems: MenuItem[] = [
    {
      label: "New conversation",
      icon: "i-lucide:message-square-plus",
      onClick: () => props.startNew()
    },
    {
      label: "Delete conversation",
      icon: "i-lucide:trash-2",
      color: "danger",
      onClick: () => props.delete()
    }
  ];

  return (
    <div
      class="contents"
      onKeyDown={(event) => {
        // Escape closes only the open menu.
        if (!event.currentTarget.contains(event.target)) event.stopPropagation();
      }}
    >
      <MenuArea title="Conversation" items={[menuItems]} menuMount={props.menuMount}>
        <div class="ph-no-capture flex flex-col gap-4 px-1">
          <For each={turnIDs()}>
            {(id, index) => (
              <Show when={turns().find((turn) => turn.id === id)}>
                {(turn) => (
                  <TurnItem
                    turn={turn()}
                    isLast={index() === turnIDs().length - 1}
                    menuItems={menuItems}
                    menuMount={props.menuMount}
                    openItem={openItem}
                  />
                )}
              </Show>
            )}
          </For>
          <Show when={conversation.queued()}>
            {(request) => (
              <div class="flex flex-col items-end gap-0.5">
                <div class="flex w-full justify-end opacity-50">
                  <MenuArea
                    title="Message"
                    items={[
                      [
                        { label: "Edit", icon: "i-lucide:pencil", onClick: conversation.editQueued }
                      ],
                      menuItems
                    ]}
                    menuMount={props.menuMount}
                  >
                    <RequestText content={request().content} open={openItem} />
                  </MenuArea>
                </div>
                <div class="flex items-center gap-0.5">
                  <span class="mr-1 text-sm text-base-400">Queued</span>
                  <Tooltip content="Edit" fixed>
                    <IconButton
                      icon="i-lucide:pencil"
                      size="small"
                      variant="ghost"
                      text="soft"
                      aria-label="Edit the queued message"
                      onClick={conversation.editQueued}
                    />
                  </Tooltip>
                </div>
              </div>
            )}
          </Show>
        </div>
      </MenuArea>
    </div>
  );
};

export { Conversation, ConversationTitle, DeleteConversationDialog };
