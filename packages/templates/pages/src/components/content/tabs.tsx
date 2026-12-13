import { Tabs } from "@andesine/ui/solid";
import clsx from "clsx";
import { type Component, For, Show } from "solid-js";
import { ScrollArea } from "../primitives/scroll-area";
import { CopyButton } from "./copy-button";

interface TabsProps {
  values: string[];
  syncKey?: string;
  variant?: "content" | "code";
  /** Rendered HTML of each tab panel. */
  panels: string[];
}

const triggerClasses = {
  content:
    "cursor-pointer rounded-md px-2 py-0.5 transition duration-200 ease-out @hover:text-base-700 focus-visible:text-base-700 data-[selected]:(bg-base-0 text-base-700 shadow-md shadow-gray-900/8 dark:shadow-black/40 outline outline-1 outline-base-200)",
  // Matches the section tabs: gradient text for the current tab, a gray line on hover.
  code: clsx(
    "relative flex h-full cursor-pointer items-center px-1.5 font-mono transition duration-200 ease-out",
    "@hover:text-base-700 focus-visible:text-base-700",
    "after:(absolute inset-x-1.5 bottom-0 h-px bg-base-400 opacity-0 transition-opacity duration-200 content-[''])",
    "@hover:after:opacity-100 focus-visible:after:opacity-100",
    "data-[selected]:(bg-gradient-to-tr bg-[length:125%_auto] bg-clip-text text-transparent! after:hidden)"
  )
};

/** Tabs in a card: a segmented control for content, or a code header with a copy button. */
const ContentTabs: Component<TabsProps> = (props) => {
  const variant = (): "content" | "code" => props.variant ?? "content";

  return (
    <Tabs.Root
      values={props.values}
      syncKey={props.syncKey}
      data-code-group={variant() === "code" || undefined}
      class="not-prose my-2 overflow-hidden rounded-xl border border-base-200 bg-base-0 shadow-[0_0_12px_0px] shadow-gray-900/8 dark:shadow-black/40"
    >
      <div
        class={clsx(
          // The standard card header: 2.25rem high, with a bottom line. The line is drawn over the
          // header, so the tabs can scroll across the full height and their indicator sits on it.
          "relative flex h-9 items-center gap-2",
          "after:(pointer-events-none absolute inset-x-0 bottom-0 h-px bg-base-200 content-[''])",
          variant() === "code" && "pl-1.5 pr-1"
        )}
      >
        {/* Many tabs scroll sideways, with a hover-only scrollbar on the bottom line. */}
        <ScrollArea
          orientation="horizontal"
          class="z-1 min-w-0 flex-1 self-stretch"
          contentClass="h-full"
          scrollbarClass="h-1.5 px-0"
          thumbClass="border-0"
        >
          <Tabs.List
            class={clsx(
              "relative flex h-full text-base-500",
              variant() === "code"
                ? "gap-1 text-xs"
                : "min-w-full items-center gap-1 bg-base-100 px-1 pb-px text-sm"
            )}
          >
            <For each={props.values}>
              {(value) => (
                <Tabs.Trigger value={value} class={clsx("shrink-0", triggerClasses[variant()])}>
                  {value}
                </Tabs.Trigger>
              )}
            </For>
            <Show when={variant() === "code"}>
              {/* On the header's bottom line, like the section tabs indicator. */}
              <Tabs.Indicator class="pointer-events-none bottom-0 h-0.5 w-[var(--width)] rounded-full bg-gradient-to-r [--transition-duration:200ms] [--transition-timing-function:ease-out]" />
            </Show>
          </Tabs.List>
        </ScrollArea>
        <Show when={variant() === "code"}>
          <div class="ml-auto flex shrink-0 items-center">
            <CopyButton />
          </div>
        </Show>
      </div>
      <For each={props.values}>
        {(value, index) => (
          <Tabs.Content
            value={value}
            class={clsx(
              variant() === "content" &&
                "prose max-w-none px-4 py-3 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
            )}
            innerHTML={props.panels[index()]}
          />
        )}
      </For>
    </Tabs.Root>
  );
};

export { ContentTabs };
