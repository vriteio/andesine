import clsx from "clsx";
import { type Component, createEffect, For, Show } from "solid-js";
import { Card } from "@andesine/components";
import type { EditorPerson } from "#editor/client-types";
import { PersonIcon } from "./person-icon";

interface ListKeyOptions {
  count: number;
  selected: number;
  setSelected(index: number): void;
  select(index: number): void;
}
interface PeopleListProps {
  class?: string;
  people: EditorPerson[];
  selected: number;
  setSelected(index: number): void;
  select(index: number): void;
}

/** Matching people, members before guests, as the list's sections. */
const filterPeople = (people: EditorPerson[], query: string): EditorPerson[] => {
  const lowerCaseQuery = query.toLowerCase();

  return people
    .filter(({ name }) => name.toLowerCase().includes(lowerCaseQuery))
    .sort((a, b) => Number(Boolean(a.guest)) - Number(Boolean(b.guest)));
};
/** Moves through the people on arrow keys and picks one on Enter or Tab. */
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
/** People to pick, in a scrolling card, as the link field's options. */
const PeopleList: Component<PeopleListProps> = (props) => {
  let list: HTMLDivElement | undefined;

  createEffect(() => {
    list?.querySelector(`[data-index="${props.selected}"]`)?.scrollIntoView({ block: "nearest" });
  });

  return (
    // A comment menu too, so a press in it keeps the comment's draft and focus.
    <Card
      class={clsx("not-prose m-0 rounded-xl bg-base-0 p-1", props.class)}
      data-menu
      data-comment-menu
      shade
    >
      <div ref={list} class="flex max-h-60 flex-col overflow-auto scrollbar-sm">
        <For
          each={props.people}
          fallback={<div class="px-2 py-1 text-sm text-base-400">No people found</div>}
        >
          {(person, index) => {
            const isSectionStart = () => {
              const previous = props.people[index() - 1];

              return !previous || Boolean(previous.guest) !== Boolean(person.guest);
            };

            return (
              <>
                <Show when={isSectionStart()}>
                  <div class="flex h-6 shrink-0 items-center px-2 text-xs font-medium text-base-400">
                    {person.guest ? "Guests" : "Members"}
                  </div>
                </Show>
                {/* Hover moves the highlight, so one item shows as highlighted. */}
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
                    props.select(index());
                  }}
                >
                  <PersonIcon image={person.image} />
                  <span class="min-w-0 flex-1 truncate pl-1 text-left">{person.name}</span>
                </button>
              </>
            );
          }}
        </For>
      </div>
    </Card>
  );
};

export { filterPeople, handleListKey, PeopleList };
