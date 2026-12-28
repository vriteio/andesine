import type { Component } from "solid-js";
import type { EditorPerson } from "#editor/client-types";
import { SuggestionList } from "#editor/ui/suggestion-list";
import { PersonIcon } from "./person-icon";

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
const PeopleList: Component<PeopleListProps> = (props) => (
  <SuggestionList
    class={props.class}
    items={props.people}
    selected={props.selected}
    setSelected={props.setSelected}
    select={props.select}
    emptyText="No people found"
    getGroup={({ guest }) => (guest ? "Guests" : "Members")}
  >
    {(person) => (
      <>
        <PersonIcon image={person.image} />
        <span class="min-w-0 flex-1 truncate pl-1 text-left">{person.name}</span>
      </>
    )}
  </SuggestionList>
);

export { filterPeople, PeopleList };
