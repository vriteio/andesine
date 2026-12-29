import { Card, Dropdown, IconButton, MENU_INPUT_CLASS, Tooltip } from "@andesine/components";
import { createMediaQuery } from "@solid-primitives/media";
import clsx from "clsx";
import { type Component, createSignal, onMount, Show, untrack } from "solid-js";
import type { EditorPerson } from "#editor/client-types";
import { handleListKey } from "#editor/ui/suggestion-list";
import { filterPeople, PeopleList } from "./people-list";
import { PersonIcon } from "./person-icon";

interface MentionEditorProps {
  person: EditorPerson;
  sheet?: boolean;
  people(): EditorPerson[];
  back(): void;
  select(person: EditorPerson): void;
}
interface MentionCardProps {
  person: EditorPerson;
  editing: boolean;
  /** People to pick from; without it, the mention can't be changed. */
  people?(): EditorPerson[];
  edit(): void;
  back(): void;
  select(person: EditorPerson): void;
}

// A comment menu too, so a press in it keeps the comment's draft and focus.
const SHEET_CARD_PROPS = { "class": "not-prose", "data-comment-menu": "" };

const MentionEditor: Component<MentionEditorProps> = (props) => {
  // Until typing, the field shows the person's name, and the list shows everyone.
  const [query, setQuery] = createSignal<string | null>(null);
  const [selected, setSelected] = createSignal(0);
  const results = () => filterPeople(props.people(), query() ?? "");
  const select = (index: number) => {
    const person = results()[index];

    if (person) props.select(person);
  };

  let input: HTMLInputElement | undefined;

  onMount(() => {
    setSelected(
      Math.max(
        0,
        results().findIndex(({ id }) => id === props.person.id)
      )
    );

    if (!props.sheet) setTimeout(() => input?.focus(), 0);
  });

  return (
    <div
      // Takes the sheet's first focus, so the field doesn't open the keyboard.
      data-autofocus={props.sheet ? "" : undefined}
      tabIndex={props.sheet ? -1 : undefined}
      class={clsx(
        "not-prose flex flex-col outline-none",
        props.sheet ? "min-h-0 max-h-[60dvh]" : "w-64 gap-2"
      )}
    >
      <Card
        class={clsx(
          "relative z-1 m-0 flex items-center gap-1 rounded-xl bg-base-0 p-1",
          props.sheet && "border-0"
        )}
        shade={!props.sheet}
      >
        <Show when={!props.sheet}>
          <Tooltip content="Go back" placement="bottom">
            <IconButton
              icon="i-lucide:arrow-left"
              variant="ghost"
              text="base"
              size="xs"
              onClick={() => props.back()}
            />
          </Tooltip>
        </Show>
        <input
          ref={input}
          class={MENU_INPUT_CLASS}
          placeholder="Search people..."
          value={query() ?? props.person.name}
          onFocus={(event) => event.currentTarget.select()}
          onInput={(event) => {
            setQuery(event.currentTarget.value);
            setSelected(0);
          }}
          onKeyDown={(event) => {
            const options = { count: results().length, selected: selected(), setSelected, select };

            event.stopPropagation();

            if (event.key === "Escape" || handleListKey(event, options)) {
              event.preventDefault();
              // Also stops the other page listeners, e.g. the comment popover's Escape.
              event.stopImmediatePropagation();
            }

            if (event.key === "Escape") props.back();
          }}
        />
      </Card>
      <PeopleList
        class={clsx(
          "w-full",
          props.sheet && "flex min-h-0 flex-col border-0 shadow-none [&>div]:max-h-none"
        )}
        people={results()}
        selected={selected()}
        setSelected={setSelected}
        select={select}
      />
    </div>
  );
};
const MentionCard: Component<MentionCardProps> = (props) => {
  const md = createMediaQuery("(min-width: 768px)");
  const handleSheetChange = (opened: boolean) => {
    if (!opened && untrack(() => props.editing)) props.back();
  };

  return (
    <>
      <Show
        when={md() && props.editing && props.people}
        fallback={
          <Card
            data-menu="mention-details"
            class="not-prose m-0 flex max-w-80 items-center gap-1 rounded-xl bg-base-0 p-1"
            shade
          >
            {/* As high as a link's details row. */}
            <div class="flex h-6.5 min-w-32 flex-1 items-center pl-0.75 pr-0.5">
              <PersonIcon image={props.person.image} class="h-5.5 w-5.5" />
              <div class="flex min-w-0 flex-col gap-0.5 pl-1.5">
                <span class="truncate text-sm font-medium leading-none text-base-700">
                  {props.person.name}
                </span>
                <Show when={props.person.email}>
                  <span class="truncate text-[10px] leading-none text-base-400">
                    {props.person.email}
                  </span>
                </Show>
              </div>
            </div>
            <Show when={props.people}>
              <Tooltip content="Change person" placement="bottom">
                <IconButton
                  icon="i-lucide:pencil"
                  variant="ghost"
                  text="base"
                  size="xs"
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => props.edit()}
                />
              </Tooltip>
            </Show>
          </Card>
        }
      >
        {(people) => (
          <MentionEditor
            person={props.person}
            people={people()}
            back={() => props.back()}
            select={props.select}
          />
        )}
      </Show>
      <Show when={!md() && props.people}>
        {(people) => (
          <Dropdown
            title="Change person"
            class="absolute"
            anchorPoint={{ x: 0, y: 0 }}
            mobileSheetDragFromContent={false}
            opensOnContextMenu={false}
            cardProps={SHEET_CARD_PROPS}
            opened={props.editing}
            setOpened={handleSheetChange}
          >
            <MentionEditor
              person={props.person}
              sheet
              people={people()}
              back={() => props.back()}
              select={props.select}
            />
          </Dropdown>
        )}
      </Show>
    </>
  );
};

export { MentionCard };
