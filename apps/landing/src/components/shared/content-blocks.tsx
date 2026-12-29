import { Checkbox, IconButton } from "@andesine/components/primitives";
import type { CodeToken } from "@andesine/editor/highlight-code";
import { Tabs, createClipboard } from "@andesine/ui/solid";
import { type Component, For, type JSX, type ParentComponent, Show, createSignal } from "solid-js";
import { Dynamic } from "solid-js/web";
import clsx from "clsx";

interface CodeTab {
  title: string;
  language: string;
  code: string;
  /** Highlighted at build time; plain code without them. */
  tokens?: CodeToken[];
}

interface CodeTabsProps {
  tabs: CodeTab[];
}

interface BlockLinkProps {
  href: string;
}

interface CalloutProps {
  title: string;
}

interface AccordionProps {
  items: Array<{ question: string; answer: string }>;
}

interface CardGridProps {
  cards: Array<{ title: string; text: string; icon: string; link?: string }>;
  columns?: 2 | 3;
}

interface ChecklistProps {
  items: string[];
}

interface StepsProps {
  steps: Array<{ title: string; text: string }>;
}

// The card of the Pages template's content blocks.
const cardClass =
  "not-prose my-2 overflow-hidden rounded-xl border border-base-200 bg-base-0 shadow-[0_0_12px_0px] shadow-gray-900/8 dark:shadow-black/40";
// Text with `backtick` spans as the editor's inline code.
const withCode = (text: string): JSX.Element =>
  text
    .split("`")
    .map((part, index) =>
      index % 2 ? (
        <code class="rounded-md bg-base-100 px-1 py-0.5 font-mono text-[0.875em] text-base-700">
          {part}
        </code>
      ) : (
        part
      )
    );
// The editor's table block.
const tableClass =
  "border-separate border-spacing-0 overflow-hidden rounded-lg border border-base-300 text-left text-base [&_:is(td,th)]:border-t [&_:is(td,th)]:border-base-300 [&_:is(td,th)]:p-2 [&_:is(td,th)]:align-top [&_tr>:is(td,th)~:is(td,th)]:border-l [&_th]:border-t-0 [&_th]:bg-base-100/80 [&_th]:font-semibold";
// The editor's syntax colors, by `highlightCode` token kind.
const tokenColors: Record<string, string> = {
  tag: "text-[var(--syntax-tag)]",
  keyword: "text-[var(--syntax-keyword)]",
  property: "text-[var(--syntax-property)]",
  value: "text-[var(--syntax-value)]",
  string: "text-[var(--syntax-string)]",
  literal: "text-[var(--syntax-literal)]",
  punctuation: "text-[var(--syntax-punctuation)]",
  separator: "text-[var(--syntax-punctuation)]"
};

// The Pages template's code group: file tabs with a gradient indicator and a copy button.
const CodeTabs: Component<CodeTabsProps> = (props) => {
  const clipboard = createClipboard();
  const [selected, setSelected] = createSignal(props.tabs[0].title);
  const icon = (): string => (clipboard.status() === true ? "i-lucide:check" : "i-lucide:copy");
  const copy = (): void => {
    void clipboard.copy(props.tabs.find((tab) => tab.title === selected())?.code ?? "");
  };

  return (
    <Tabs.Root
      values={props.tabs.map((tab) => tab.title)}
      onValueChange={(details) => setSelected(details.value)}
      class={cardClass}
    >
      {/* The line sits 1px up, so the 3px indicator is centered on it. */}
      <div class="relative flex h-9 items-center gap-2 pl-1.5 pr-1 after:(pointer-events-none absolute inset-x-0 bottom-px h-px bg-base-200 content-[''])">
        <Tabs.List class="relative z-1 flex h-full min-w-0 flex-1 gap-1 overflow-x-auto text-xs text-base-500 [scrollbar-width:none]">
          <For each={props.tabs}>
            {(tab) => (
              <Tabs.Trigger
                value={tab.title}
                class="relative flex h-full shrink-0 cursor-pointer items-center px-1.5 font-mono transition duration-200 ease-out @hover:text-base-700 focus-visible:text-base-700 data-[selected]:(bg-gradient-to-tr bg-[length:125%_auto] bg-clip-text text-transparent!)"
              >
                {tab.title}
              </Tabs.Trigger>
            )}
          </For>
          <Tabs.Indicator class="pointer-events-none bottom-0 h-[3px] w-[var(--width)] rounded-full bg-gradient-to-r [--transition-duration:200ms] [--transition-timing-function:ease-out]" />
        </Tabs.List>
        <IconButton
          icon={icon()}
          variant="ghost"
          size="xs"
          text="softer"
          aria-label="Copy code"
          onClick={copy}
        />
      </div>
      <For each={props.tabs}>
        {(tab) => (
          <Tabs.Content value={tab.title}>
            <pre class="overflow-x-auto p-4 [scrollbar-color:rgb(var(--base-200))_transparent] [scrollbar-width:thin] font-mono text-sm leading-6 text-base-700">
              <For each={tab.tokens} fallback={tab.code}>
                {(token) => <span class={tokenColors[token.kind]}>{token.text}</span>}
              </For>
            </pre>
          </Tabs.Content>
        )}
      </For>
    </Tabs.Root>
  );
};
// A link inside a block, as entry links: the globe icon, then the underlined text.
const BlockLink: ParentComponent<BlockLinkProps> = (props) => (
  <a
    href={props.href}
    class="group underline decoration-base-300 transition-colors @hover:decoration-base-400"
  >
    <span
      aria-hidden="true"
      class="i-lucide:globe mr-0.5 inline-block h-[0.875em] w-[0.875em] align-[-0.0625em] text-base-400 group-hover:text-base-500"
    />
    {props.children}
  </a>
);
// The Pages template's tip callout.
const Callout: ParentComponent<CalloutProps> = (props) => (
  <aside role="note" class={clsx(cardClass, "flex gap-3 px-4 py-3")}>
    <span aria-hidden="true" class="i-lucide:lightbulb mt-1 h-5 w-5 shrink-0 bg-gradient-to-tr" />
    <div class="min-w-0 flex-1 text-base-700">
      <p class="font-semibold text-base-900">{props.title}</p>
      <p>{props.children}</p>
    </div>
  </aside>
);

// The Pages template's numbered steps, joined by a line.
const Steps: Component<StepsProps> = (props) => (
  <ol data-element class="not-prose my-2 list-none p-0 [counter-reset:step]">
    <For each={props.steps}>
      {(step) => (
        <li class="relative m-0 pl-11 [counter-increment:step] [&:not(:last-child)]:pb-4 before:(absolute left-0 top-0 flex h-7 w-7 items-center justify-center rounded-lg bg-base-0 text-sm font-medium text-base-700 shadow-md shadow-gray-900/8 dark:shadow-black/40 outline outline-1 -outline-offset-1 outline-base-200 content-[counter(step)]) [&:not(:last-child)]:after:(absolute bottom-2 left-3.5 top-9 w-px rounded-full bg-base-200 content-[''])">
          <p class="mt-0.5 font-semibold text-base-900">{step.title}</p>
          <p class="mt-1 text-base-700">{withCode(step.text)}</p>
        </li>
      )}
    </For>
  </ol>
);

// The Pages template's accordion, one per question.
const Accordion: Component<AccordionProps> = (props) => (
  <For each={props.items}>
    {(item) => (
      <details class={cardClass}>
        <summary class="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 px-4 py-1.5 font-semibold text-base-900 transition duration-200 ease-out @hover:bg-base-100 dark:@hover:bg-base-150 focus-visible:bg-base-100 dark:focus-visible:bg-base-150 [[open]>&]:bg-base-100 dark:[[open]>&]:bg-base-150 [&::-webkit-details-marker]:hidden">
          {item.question}
          <span
            aria-hidden="true"
            class="i-lucide:chevron-right h-4.5 w-4.5 shrink-0 text-base-400 transition-transform duration-200 [[open]>summary>&]:rotate-90"
          />
        </summary>
        <p class="border-t border-base-200 px-4 py-3 text-base-700">{withCode(item.answer)}</p>
      </details>
    )}
  </For>
);

// The editor's task list, all checked; disabled, but at full opacity as the page's content.
const Checklist: Component<ChecklistProps> = (props) => (
  <ul class="not-prose my-2 flex list-none flex-col gap-2 p-0 text-base-700 [&_[data-disabled]]:!opacity-100">
    <For each={props.items}>
      {(item) => (
        <li class="flex items-start gap-2">
          <span aria-hidden="true" class="flex min-h-7 shrink-0 items-center">
            <Checkbox checked disabled />
          </span>
          <span class="leading-7">{withCode(item)}</span>
        </li>
      )}
    </For>
  </ul>
);

// The Pages template's card grid; linked cards get an arrow and a hover state.
const CardGrid: Component<CardGridProps> = (props) => (
  <div
    class={clsx(
      "not-prose my-2 grid gap-4",
      props.columns === 2 ? "@xl:grid-cols-2" : "@2xl:grid-cols-3"
    )}
  >
    <For each={props.cards}>
      {(card) => (
        <Dynamic
          component={card.link ? "a" : "div"}
          href={card.link}
          class={clsx(
            "flex flex-col gap-2 rounded-xl border border-base-200 bg-base-0 p-4 shadow-[0_0_12px_0px] shadow-gray-900/8 dark:shadow-black/40",
            card.link &&
              "transition duration-200 ease-out @hover:bg-base-100 dark:@hover:bg-base-150 focus-visible:bg-base-100 dark:focus-visible:bg-base-150"
          )}
        >
          <span aria-hidden="true" class={clsx("h-6 w-6 bg-gradient-to-tr", card.icon)} />
          <span class="flex items-center gap-1 font-semibold text-base-900">
            {card.title}
            <Show when={card.link}>
              <span aria-hidden="true" class="i-lucide:arrow-right h-4 w-4 text-base-400" />
            </Show>
          </span>
          <span class="text-sm text-base-500">{card.text}</span>
        </Dynamic>
      )}
    </For>
  </div>
);

export {
  Accordion,
  BlockLink,
  Callout,
  CardGrid,
  Checklist,
  CodeTabs,
  Steps,
  tableClass,
  withCode,
  type CodeTab
};
