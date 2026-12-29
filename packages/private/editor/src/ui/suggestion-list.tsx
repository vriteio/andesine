import clsx from "clsx";
import { createEffect, For, type JSX, Show } from "solid-js";
import { Card, createRef, ScrollShadow } from "@andesine/components";

interface ListKeyOptions {
  count: number;
  selected: number;
  setSelected(index: number): void;
  select(index: number): void;
}
interface SuggestionListProps<Item> {
  class?: string;
  items: Item[];
  selected: number;
  setSelected(index: number): void;
  select(index: number): void;
  emptyText: string;
  getGroup(item: Item): string;
  children(item: Item): JSX.Element;
}

const handleListKey = (event: KeyboardEvent, options: ListKeyOptions): boolean => {
  const { count, selected } = options;

  if (count === 0) return false;

  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const step = event.key === "ArrowDown" ? 1 : -1;

    options.setSelected((selected + step + count) % count);

    return true;
  }

  if (event.key !== "Enter" && event.key !== "Tab") return false;

  options.select(selected);

  return true;
};
const SuggestionList = <Item,>(props: SuggestionListProps<Item>): JSX.Element => {
  const [listRef, setListRef] = createRef<HTMLElement | null>(null);

  createEffect(() => {
    listRef()
      ?.querySelector(`[data-index="${props.selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  });

  return (
    // A comment menu too, so a press keeps the comment's draft and focus.
    <Card
      class={clsx(
        "not-prose relative m-0 overflow-hidden rounded-xl bg-base-0 px-1 py-0",
        props.class
      )}
      data-menu
      data-comment-menu
      shade
    >
      <ScrollShadow color="white" scrollableContainerRef={listRef} />
      <div
        ref={setListRef}
        class="flex max-h-62 flex-col overflow-auto py-1 scrollbar-sm scrollbar-white"
      >
        <For
          each={props.items}
          fallback={<div class="px-2 py-1 text-sm text-base-400">{props.emptyText}</div>}
        >
          {(item, index) => {
            const isSectionStart = () => {
              const previous = props.items[index() - 1];

              return !previous || props.getGroup(previous) !== props.getGroup(item);
            };

            return (
              <>
                <Show when={isSectionStart()}>
                  <div class="flex h-6 shrink-0 items-center px-2 text-xs font-medium text-base-400">
                    {props.getGroup(item)}
                  </div>
                </Show>
                <button
                  type="button"
                  data-index={index()}
                  class={clsx(
                    "flex w-full shrink-0 items-center rounded-lg py-0.5 pl-1 pr-0.5 text-sm font-medium text-base-700",
                    props.selected === index() && "bg-gradient-to-r from-base-500/10 to-transparent"
                  )}
                  onMouseMove={() => props.setSelected(index())}
                  onPointerDown={(event) => {
                    event.preventDefault();

                    // A touch can start a scroll, so it selects on click.
                    if (event.pointerType !== "touch") props.select(index());
                  }}
                  onClick={() => props.select(index())}
                >
                  {props.children(item)}
                </button>
              </>
            );
          }}
        </For>
      </div>
    </Card>
  );
};

export { handleListKey, SuggestionList };
