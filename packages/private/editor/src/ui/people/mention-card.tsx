import { Card, IconButton, MENU_INPUT_CLASS, Tooltip } from "@andesine/components";
import { type Component, createSignal, onMount, Show } from "solid-js";
import type { EditorPerson } from "#editor/client-types";
import { filterPeople, handleListKey, PeopleList } from "./people-list";

interface MentionEditorProps {
  person: EditorPerson;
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
    setTimeout(() => {
      input?.focus();
      input?.select();
    }, 0);
  });

  return (
    <div class="not-prose flex w-64 flex-col gap-2">
      <Card class="m-0 flex items-center gap-1 rounded-xl bg-base-0 p-1" shade>
        <Tooltip content="Go back" placement="bottom">
          <IconButton
            icon="i-lucide:arrow-left"
            variant="ghost"
            text="base"
            size="xs"
            onClick={() => props.back()}
          />
        </Tooltip>
        <input
          ref={input}
          class={MENU_INPUT_CLASS}
          placeholder="Search people..."
          value={query() ?? props.person.name}
          onInput={(event) => {
            setQuery(event.currentTarget.value);
            setSelected(0);
          }}
          onKeyDown={(event) => {
            const options = { count: results().length, selected: selected(), setSelected, select };

            if (event.key === "Escape" || handleListKey(event, options)) {
              event.preventDefault();
              event.stopPropagation();
            }

            if (event.key === "Escape") props.back();
          }}
        />
      </Card>
      <PeopleList
        class="w-full"
        people={results()}
        selected={selected()}
        setSelected={setSelected}
        select={select}
      />
    </div>
  );
};
/** A mention's person in one row, as a link's details, or the people to change it to. */
const MentionCard: Component<MentionCardProps> = (props) => {
  return (
    <Show
      when={props.editing && props.people}
      fallback={
        <Card
          data-menu="mention-details"
          class="not-prose m-0 flex max-w-80 items-center gap-1 rounded-xl bg-base-0 p-1"
          shade
        >
          {/* As high as a link's details row. */}
          <div class="flex h-6.5 min-w-32 flex-1 items-center pl-0.75 pr-0.5">
            <div class="flex h-5.5 w-5.5 shrink-0 items-center justify-center">
              <Show
                when={props.person.image}
                fallback={<div class="i-lucide:circle-user h-5 w-5 text-base-400" />}
              >
                {(image) => <img src={image()} alt="" class="h-5 w-5 rounded-md object-cover" />}
              </Show>
            </div>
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
  );
};

export { MentionCard };
