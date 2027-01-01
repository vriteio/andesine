import { Button, IconButton, Tooltip } from "@andesine/components";
import type { AssistantChange, AssistantMessage } from "@andesine/contracts/entities";
import { ProposalChanges, SHADED_ROW_CLASS, StepRow } from "@andesine/editor/prompt";
import { revalidate, useNavigate, useSearchParams } from "@solidjs/router";
import clsx from "clsx";
import { type Component, createMemo, createSignal, For, Index, Show } from "solid-js";
import { Markdown } from "#web/components/markdown";
import { TimeAgo } from "#web/components/time-ago";
import { useClipboard } from "#web/context/clipboard";
import { useConversation } from "#web/context/conversation";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import { entryDraftQuery } from "#web/lib/data";
import { getSectionTarget, type SearchNavigationState } from "#web/lib/search-navigation";
import { withWorkspacePanelParams } from "../../panel-navigation";
import { useSchemaActions } from "../../side-panel/explorer/schema-actions";
import { useCommands } from "../commands";
import { AndeLoader } from "./ande-loader";
import { citeSources, removeCitations } from "./citations";
import { ElapsedTime } from "./elapsed-time";
import { StepItem, SwapLabel } from "./step-item";
import { getCreatedItems, getStepNodes } from "./turns";
import { useItemLinks } from "./use-item-links";

interface AnswerContent {
  text: string;
  replies: string[];
}
interface ChangeItemProps {
  change: AssistantChange;
  open(id: string): void;
  review(): void;
}
interface ResultProps {
  message: AssistantMessage;
  isLast: boolean;
  update(content: string): void;
  retry(): void;
  openItem(path: string): void;
}

const SHADED_ACTION_CLASS = "@hover:bg-base-500/10 dark:@hover:bg-base-500/10";
const INLINE_BUTTON_CLASS =
  "bg-base-50 @hover:bg-base-100 dark:@hover:bg-base-150 focus-visible:bg-base-100 dark:focus-visible:bg-base-150";
const PALETTE_BUTTON_CLASS =
  "max-md:bg-base-50 max-md:@hover:bg-base-100 max-md:dark:@hover:bg-base-150 max-md:focus-visible:bg-base-100 max-md:dark:focus-visible:bg-base-150";
const MESSAGE_ACTIONS_CLASS =
  "transition-opacity delay-200 duration-200 ease-out media-mouse:opacity-0 media-mouse:group-hover/message:opacity-100 media-mouse:group-hover/message:delay-100 media-mouse:focus-within:opacity-100 media-mouse:focus-within:delay-0";
// A longer note between steps shows until the next step.
const MIN_SHOWN_LENGTH = 200;
/** In rem; must match the class of a step's row. */
const STEP_HEIGHT = 1.75;
/** An answer ends with its replies, as [[Reply]] lines; they can be incomplete. */
const REPLIES_PATTERN = /(?:^|\n)[ \t]*\[\[[^\n]*(?:\n\s*\[\[[^\n]*)*\s*$/;

const splitReplies = (content: string): AnswerContent => {
  const [lines = ""] = REPLIES_PATTERN.exec(content) ?? [];

  return {
    text: content.slice(0, content.length - lines.length).trimEnd(),
    replies: Array.from(lines.matchAll(/\[\[([^[\]]+)\]\]/g), ([, reply]) => reply.trim())
  };
};
/** Closes half-written Markdown at the end, so it doesn't show as symbols. */
const completeMarkdown = (text: string): string => {
  const completed = text
    .replace(/\[[^\]\n]*(?:\](?:\([^)\n]*)?)?$/, "")
    .replace(/\*+$/, "")
    .replace(/(?:^|\n)[ \t]*(?:[-+*]|\d+\.)?[ \t]*$/, "");
  const lastBlock = completed.slice(completed.lastIndexOf("\n") + 1);
  const isBoldOpen = lastBlock.split("**").length % 2 === 0;

  return isBoldOpen ? `${completed.trimEnd()}**` : completed;
};
const ChangeItem: Component<ChangeItemProps> = (props) => {
  const { content } = useWorkspace();
  const collection = () => content.collections.get({ collectionID: props.change.id });
  const name = () => (content.entries.get({ entryID: props.change.id }) ?? collection())?.name;

  return (
    <StepRow
      shaded={Boolean(name())}
      icon={
        <div
          class={clsx(
            "h-4 w-4 shrink-0 text-base-400",
            props.change.versionID
              ? "i-lucide:pencil"
              : collection()
                ? "i-material-symbols:create-new-folder-outline-rounded"
                : "i-lucide:file-plus-2"
          )}
        />
      }
    >
      <div class="flex min-w-0 flex-1 items-center gap-1.5">
        <Show
          when={name()}
          fallback={<span class="min-w-0 flex-1 truncate text-base-500">Deleted item</span>}
        >
          <button
            type="button"
            class="min-w-0 flex-1 truncate text-left font-medium media-mouse:cursor-pointer"
            onClick={() => props.open(props.change.id)}
          >
            {name()}
          </button>
        </Show>
        <Show when={props.change.versionID && name()}>
          <Button
            size="small"
            variant="ghost"
            text="soft"
            class={SHADED_ACTION_CLASS}
            onClick={() => props.review()}
          >
            Review
          </Button>
        </Show>
      </div>
    </StepRow>
  );
};
const Result: Component<ResultProps> = (props) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const palette = usePalette();
  const conversation = useConversation();
  const { copyText } = useClipboard();
  const { confirmProposal } = useSchemaActions();
  const getCommands = useCommands();
  const { getLinkItem, getName, getSource } = useItemLinks();
  const [opened, setOpened] = createSignal(false);
  const buttonClass = conversation.inline ? INLINE_BUTTON_CLASS : PALETTE_BUTTON_CLASS;
  const running = () => props.message.state === "running";
  const isFailed = () => ["failed", "limited"].includes(props.message.state);
  const billing = createMemo(() => {
    if (props.message.state !== "limited") return;

    return getCommands().find(({ id, input }) => {
      return id === "open_settings" && input?.options?.().some((page) => page.id === "billing");
    });
  });
  const getStepState = (index: number) => {
    const state = props.message.state === "limited" ? "failed" : props.message.state;
    const isEnded = state === "failed" || state === "stopped";

    return isEnded && index === nodes().length - 1 ? state : "done";
  };
  const answer = createMemo(() => {
    const { text, replies } = splitReplies(props.message.content);

    return { text: running() ? completeMarkdown(text) : text, replies };
  });
  const cited = createMemo(() => citeSources(answer().text, getSource));
  const isAnswerShown = () => {
    return Boolean(answer().text) && (!running() || answer().text.length >= MIN_SHOWN_LENGTH);
  };
  const created = createMemo(() => {
    return getCreatedItems(props.message).filter(({ id }) => !props.message.content.includes(id));
  });
  const nodes = createMemo(() => getStepNodes(props.message, getName));
  const activity = () => {
    if (!running() || isAnswerShown()) return "";
    if (props.message.content) return "Writing";

    return nodes().length ? "" : "Thinking";
  };
  const reservedHeight = () => {
    if (!running() || isAnswerShown()) return 0;

    return (nodes().length + (activity() ? 2 : 1)) * STEP_HEIGHT;
  };
  const title = () => {
    const { length } = nodes();

    if (props.message.title) return props.message.title;

    return length === 1 ? "1 step" : `${length} steps`;
  };
  const currentStep = () => {
    const node = nodes().at(-1);
    const item = node?.change?.id ?? node?.targets.at(-1);

    if (props.message.content) return "Writing";
    if (!node) return "Thinking";

    return item ? `${node.label} ${getName(item) ?? item}` : node.label;
  };
  const review = ({ id, versionID }: AssistantChange) => {
    void revalidate(entryDraftQuery.keyFor({ id }));
    props.openItem(`${id}?version=${versionID}&compare=current&compareView=inline`);
  };
  const openBilling = () => {
    palette.close();
    billing()?.run("billing");
  };
  const openLink = (href: string, event: MouseEvent) => {
    const url = new URL(href, location.href);
    const isNewTab = event.metaKey || event.ctrlKey;

    if (url.origin !== location.origin || isNewTab) return;

    event.preventDefault();

    const id = url.pathname.split("/").pop()!;

    if (id.startsWith("coll_")) {
      props.openItem(id);

      return;
    }

    const state: SearchNavigationState = { searchTarget: getSectionTarget(id, url.hash) };

    navigate(withWorkspacePanelParams(`${url.pathname}${url.search}`, searchParams), { state });
    palette.close();
  };

  return (
    <div class="group/message flex min-w-0 flex-col gap-1.5">
      <Show when={nodes().length > 0 || activity()}>
        <div class="flex min-w-0 flex-col">
          <button
            type="button"
            class={clsx(
              "flex min-h-8 min-w-0 items-center gap-1.5 text-left text-base font-medium transition-colors media-mouse:cursor-pointer disabled:cursor-default",
              !running() && !opened() && "text-base-400",
              nodes().length > 0 && SHADED_ROW_CLASS
            )}
            aria-expanded={opened()}
            disabled={!nodes().length}
            onClick={() => setOpened(!opened())}
          >
            <Show
              when={running()}
              fallback={
                <div
                  class={clsx(
                    "i-andesine:ande h-5 w-5 shrink-0",
                    opened() && "bg-gradient-to-tr from-secondary via-primary to-secondary"
                  )}
                />
              }
            >
              <AndeLoader class="h-5 w-5" />
            </Show>
            <SwapLabel label={running() ? currentStep() : title()} active={running()} />
            <Show when={running() || props.message.finishedAt}>
              <ElapsedTime
                startedAt={props.message.createdAt}
                finishedAt={props.message.finishedAt}
              />
            </Show>
            <Show when={nodes().length > 0}>
              <div
                class={clsx(
                  "ml-auto h-4 w-4 shrink-0 text-base-400",
                  opened() ? "i-lucide:chevron-down" : "i-lucide:chevron-right"
                )}
              />
            </Show>
          </button>
          <Show when={opened() && nodes().length > 0}>
            <ul
              class="flex min-w-0 flex-col transition-[min-height] duration-300 ease-out motion-reduce:transition-none"
              style={{ "min-height": `${reservedHeight()}rem` }}
            >
              {/* By position, so a row stays as its step gets more items. */}
              <Index each={nodes()}>
                {(node, index) => (
                  <Show
                    when={node().change}
                    fallback={
                      <StepItem
                        node={node()}
                        state={getStepState(index)}
                        active={running() && !props.message.content && index === nodes().length - 1}
                      />
                    }
                  >
                    {(change) => (
                      <ChangeItem
                        change={change()}
                        open={props.openItem}
                        review={() => review(change())}
                      />
                    )}
                  </Show>
                )}
              </Index>
              <Show when={activity()}>
                <StepItem node={{ label: activity(), targets: [] }} state="done" active />
              </Show>
            </ul>
          </Show>
        </div>
      </Show>
      <Show when={isAnswerShown()}>
        <Markdown
          class={clsx(
            "min-w-0 ![&>:first-child>:first-child]:mt-0 ![&>:last-child>:last-child]:mb-0",
            isFailed() && "text-red-600 dark:text-red-400"
          )}
          content={cited().text}
          getLinkItem={getLinkItem}
          onLinkClick={openLink}
        />
      </Show>
      <Show when={!running() && created().length > 0}>
        <ul class="flex min-w-0 flex-col" aria-label="New items">
          <For each={created()}>
            {(change) => (
              <ChangeItem change={change} open={props.openItem} review={() => review(change)} />
            )}
          </For>
        </ul>
      </Show>
      <Show when={!running() && cited().sources.length > 0}>
        <ol class="flex min-w-0 flex-col text-sm" aria-label="Sources">
          <For each={cited().sources}>
            {({ href, name, icon, footnotes }) => (
              <li class={clsx("flex min-h-7 items-center", SHADED_ROW_CLASS)}>
                <a
                  href={href}
                  title={name}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="flex min-h-7 min-w-0 flex-1 items-center gap-1.5"
                  onClick={(event) => openLink(href, event)}
                >
                  <div class="flex w-5 shrink-0 items-center justify-center">
                    <div class={clsx("h-4 w-4 text-base-400", icon)} />
                  </div>
                  <span class="min-w-0 flex-1 truncate font-medium">{name}</span>
                </a>
                <div class="flex max-w-1/2 shrink-0 flex-wrap justify-end">
                  <For each={footnotes}>
                    {(footnote) => (
                      <a
                        href={footnote.href}
                        aria-label={`Source ${footnote.number}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="flex min-h-7 items-center px-1 font-mono text-xs text-base-400 @hover:text-base-700"
                        onClick={(event) => openLink(footnote.href, event)}
                      >
                        [{footnote.number}]
                      </a>
                    )}
                  </For>
                </div>
              </li>
            )}
          </For>
        </ol>
      </Show>
      <Show when={props.message.state === "limited"}>
        <Show
          when={billing()}
          fallback={
            <span class="text-sm text-base-400">
              Ask a workspace admin to change the plan or the spending limit.
            </span>
          }
        >
          <Button class={clsx("self-start", buttonClass)} variant="secondary" onClick={openBilling}>
            Open billing
          </Button>
        </Show>
      </Show>
      <Show when={props.message.state === "stopped"}>
        <span class="text-sm text-base-400">Stopped</span>
      </Show>
      <Show when={props.message.proposal}>
        {(proposal) => (
          <div class="pb-2">
            <ProposalChanges
              proposal={proposal()}
              canDecide
              dismissClass={buttonClass}
              openItem={props.openItem}
              apply={async () => {
                if (await confirmProposal(proposal())) {
                  await conversation.decide(props.message, "apply");
                }
              }}
              dismiss={() => conversation.decide(props.message, "dismiss")}
            />
          </div>
        )}
      </Show>
      <Show when={!running()}>
        <Show when={props.isLast && answer().replies.length > 0}>
          <div class="flex flex-wrap gap-1.5">
            <For each={answer().replies}>
              {(reply) => (
                <Button
                  class={buttonClass}
                  variant="secondary"
                  disabled={conversation.sending()}
                  onClick={() => props.update(reply)}
                >
                  {reply}
                </Button>
              )}
            </For>
          </div>
        </Show>
      </Show>
      {/* Keeps its space during the run, so nothing moves at the end. */}
      <div
        class={clsx(
          "flex min-h-7 items-center gap-0.5",
          running() && "invisible",
          props.message.state === "done" && MESSAGE_ACTIONS_CLASS
        )}
      >
        <Show when={answer().text && !isFailed()}>
          <Tooltip content="Copy" fixed>
            <IconButton
              icon="i-lucide:copy"
              size="small"
              variant="ghost"
              text="soft"
              aria-label="Copy"
              onClick={() => copyText(removeCitations(answer().text))}
            />
          </Tooltip>
        </Show>
        <Show when={props.isLast}>
          <Tooltip content="Try again" fixed>
            <IconButton
              icon="i-lucide:refresh-cw"
              size="small"
              variant="ghost"
              text="soft"
              aria-label="Try again"
              disabled={conversation.sending()}
              onClick={() => props.retry()}
            />
          </Tooltip>
        </Show>
        <TimeAgo
          class="ml-1 text-sm text-base-400 cursor-default"
          date={props.message.finishedAt ?? props.message.createdAt}
        />
      </div>
    </div>
  );
};

export { MESSAGE_ACTIONS_CLASS, Result, splitReplies };
