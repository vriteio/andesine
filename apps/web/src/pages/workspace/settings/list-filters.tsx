import {
  Button,
  DropdownMenu,
  IconButton,
  TagInput,
  Tooltip,
  type MenuItem
} from "@andesine/components";
import clsx from "clsx";
import {
  type Accessor,
  type Component,
  createMemo,
  createSignal,
  createEffect,
  For,
  type JSX,
  Show
} from "solid-js";

interface ListFilterOption {
  label: string;
  value: string;
}
interface ListFilterDefinition {
  key: string;
  label: string;
  icon: string;
  /** Without options, the filter matches text values, in one chip only. */
  options?: ListFilterOption[];
  /** Most text values, e.g. 1 for a server search. */
  maxValues?: number;
}
interface ListFilterDraft {
  key: string;
  values: string[];
}
interface ListFilter extends ListFilterDraft {
  id: number;
}
interface ListFilters {
  definitions: Accessor<ListFilterDefinition[]>;
  filters: Accessor<ListFilter[]>;
  setFilters(filters: ListFilter[]): void;
  values(key: string): string[];
  matches(key: string, test: (value: string) => boolean): boolean;
}
interface ListFiltersProps {
  filters: ListFilters;
}
interface AddListFilterProps extends ListFiltersProps {
  outlined?: boolean;
}
interface ListFilterMenuProps {
  definitions: ListFilterDefinition[];
  filter: ListFilterDraft;
  actions: Array<MenuItem | (() => JSX.Element)>;
  disabled?: boolean;
  opened: boolean;
  placement: "bottom-end" | "bottom-start";
  title: string;
  trigger: Component<{ contextMenu: boolean; opened: boolean }>;
  setOpened(opened: boolean): void;
  update(update: Partial<ListFilterDraft>): void;
}
interface ListFilterChipProps extends ListFiltersProps {
  id: number;
}

/** Filter state shared by a list's add button and chips; filters AND, values OR. */
const createListFilters = (
  definitions: Accessor<ListFilterDefinition[]>,
  onChange?: (filters: ListFilter[]) => void
): ListFilters => {
  const memoizedDefinitions = createMemo(definitions);
  const [filters, setFilterList] = createSignal<ListFilter[]>([]);
  const setFilters = (next: ListFilter[]) => {
    setFilterList(next);
    onChange?.(next);
  };
  const values = (key: string) => {
    return filters()
      .filter((filter) => filter.key === key)
      .flatMap(({ values }) => values);
  };
  const matches = (key: string, test: (value: string) => boolean) => {
    const keyValues = values(key);

    return keyValues.length === 0 || keyValues.some(test);
  };

  return {
    definitions: memoizedDefinitions,
    filters,
    setFilters,
    values,
    matches
  };
};

const findDefinition = (definitions: ListFilterDefinition[], key: string) => {
  return definitions.find((definition) => definition.key === key);
};

const ListFilterMenu: Component<ListFilterMenuProps> = (props) => {
  // Read apart from the value, so typing doesn't rebuild the items and their input.
  const key = createMemo(() => props.filter.key);
  const definition = () => findDefinition(props.definitions, key());
  const valueItem = (): MenuItem | (() => JSX.Element) => {
    const options = definition()?.options;

    if (!options) {
      return () => (
        <div class="w-full min-w-0 p-1">
          <TagInput
            disableAutoFocus
            label="Values"
            maxValues={definition()?.maxValues}
            values={props.filter.values}
            setValues={(values) => props.update({ values })}
            placeholder="Add value"
          />
        </div>
      );
    }

    const selected = options.find((option) => option.value === props.filter.values[0]);

    return {
      icon: "i-lucide:list",
      label: selected ? `Value: ${selected.label}` : "Value",
      items: options.map((option) => ({
        label: option.label,
        selected: option.value === props.filter.values[0],
        closeOnSelect: false,
        onClick: () => props.update({ values: [option.value] })
      }))
    };
  };
  const menuItems = (): Array<Array<MenuItem | (() => JSX.Element)>> => [
    [
      {
        icon: definition()?.icon ?? "i-lucide:list-filter",
        label: `Field: ${definition()?.label ?? ""}`,
        items: props.definitions.map((option) => ({
          icon: option.icon,
          label: option.label,
          selected: option.key === key(),
          closeOnSelect: false,
          onClick: () => {
            if (option.key !== key()) props.update({ key: option.key, values: [] });
          }
        }))
      }
    ],
    [valueItem()],
    props.actions
  ];

  return (
    <DropdownMenu
      title={props.title}
      items={menuItems()}
      opened={props.opened}
      setOpened={props.setOpened}
      disabled={props.disabled}
      placement={props.placement}
      cardProps={{ class: "![&>div]:overflow-visible md:w-64" }}
      subMenuCardProps={{}}
      trigger={props.trigger}
    />
  );
};
const AddListFilter: Component<AddListFilterProps> = (props) => {
  const [opened, setOpened] = createSignal(false);
  const [draft, setDraft] = createSignal<ListFilterDraft>({ key: "", values: [] });
  // Used text filters and options are left out, and so is a filter without options left.
  const available = () => {
    return props.filters.definitions().flatMap((definition) => {
      const used = props.filters.values(definition.key);
      const options = definition.options?.filter((option) => !used.includes(option.value));
      const textUsed = !definition.options && used.length > 0;

      return textUsed || options?.length === 0 ? [] : [{ ...definition, options }];
    });
  };
  const valid = () => {
    return Boolean(findDefinition(available(), draft().key) && draft().values.length > 0);
  };
  const add = () => {
    if (!valid()) return;

    const id = Math.max(0, ...props.filters.filters().map((filter) => filter.id)) + 1;

    props.filters.setFilters([...props.filters.filters(), { id, ...draft() }]);
    setOpened(false);
  };

  createEffect(() => {
    if (!opened()) setDraft({ key: available()[0]?.key ?? "", values: [] });
  });

  return (
    <ListFilterMenu
      title="Add filter"
      definitions={available()}
      filter={draft()}
      update={(update) => setDraft((current) => ({ ...current, ...update }))}
      actions={[
        () => (
          <div class="p-1 pb-1.5 md:pb-1">
            <Button
              type="button"
              class={clsx(
                "w-full justify-center md:py-0.5",
                !valid() && "!cursor-default opacity-70"
              )}
              aria-disabled={!valid()}
              onClick={add}
            >
              Add filter
            </Button>
          </div>
        )
      ]}
      opened={opened()}
      setOpened={setOpened}
      disabled={available().length === 0}
      placement="bottom-end"
      trigger={() => (
        <Tooltip content="Add filter">
          <IconButton
            variant={props.outlined ? "secondary" : "ghost"}
            icon="i-lucide:list-filter-plus"
            disabled={available().length === 0}
            aria-label="Add filter"
          />
        </Tooltip>
      )}
    />
  );
};
const ListFilterChip: Component<ListFilterChipProps> = (props) => {
  const [opened, setOpened] = createSignal(false);
  const filter = () => props.filters.filters().find(({ id }) => id === props.id);
  const definition = () => findDefinition(props.filters.definitions(), filter()?.key ?? "");
  const valueLabel = () => {
    const values = filter()?.values ?? [];
    const options = definition()?.options;

    return options
      ? options.find((option) => option.value === values[0])?.label
      : values.join(", ");
  };
  const update = (update: Partial<ListFilterDraft>) => {
    props.filters.setFilters(
      props.filters.filters().map((filter) => {
        return filter.id === props.id ? { ...filter, ...update } : filter;
      })
    );
  };
  // Text fields used in other chips are left out; equal lists keep the menu from rebuilding.
  const definitions = createMemo(
    () => {
      const otherKeys = props.filters
        .filters()
        .filter(({ id }) => id !== props.id)
        .map(({ key }) => key);

      return props.filters.definitions().filter((definition) => {
        return definition.options || !otherKeys.includes(definition.key);
      });
    },
    [],
    {
      equals: (previous, next) => {
        return previous.length === next.length && previous.every((item, i) => item === next[i]);
      }
    }
  );
  const remove = () => {
    props.filters.setFilters(props.filters.filters().filter((filter) => filter.id !== props.id));
  };
  // Drops a chip left empty, after the input's blur adds any typed value.
  const changeOpened = (next: boolean) => {
    setOpened(next);

    if (next) return;

    setTimeout(() => {
      const empty = filter() && !filter()!.values.length;

      if (empty) remove();
    });
  };

  return (
    <ListFilterMenu
      title="Filter"
      definitions={definitions()}
      filter={filter() ?? { key: "", values: [] }}
      update={update}
      actions={[
        { icon: "i-lucide:trash-2", label: "Delete filter", color: "danger", onClick: remove }
      ]}
      opened={opened()}
      setOpened={changeOpened}
      placement="bottom-start"
      trigger={() => (
        <Button
          variant="secondary"
          class="flex max-w-64 items-center gap-1 p-0.5 pl-1.5 pr-0.5"
          aria-label={`Edit filter: ${definition()?.label ?? ""}`}
          badge
        >
          <span class="min-w-0 truncate text-base-500">{definition()?.label}</span>
          <Show when={valueLabel()} keyed>
            {(label) => <span class="min-w-0 truncate">{label}</span>}
          </Show>
          <span
            aria-hidden="true"
            class="group/filter inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md @hover:bg-red-500/10 dark:@hover:bg-red-500/20"
            onClick={(event) => {
              event.stopPropagation();
              event.preventDefault();
              remove();
            }}
          >
            <span class="i-lucide:x h-4 w-4 text-base-400 media-mouse:group-hover/filter:text-red-500" />
          </span>
        </Button>
      )}
    />
  );
};
const ListFilterChips: Component<ListFiltersProps> = (props) => {
  // Keyed by ID, so a chip and its menu stay while it changes.
  const ids = () => props.filters.filters().map(({ id }) => id);

  return (
    <Show when={ids().length > 0}>
      <div class="mb-2 flex flex-wrap items-center gap-1">
        <For each={ids()}>{(id) => <ListFilterChip filters={props.filters} id={id} />}</For>
      </div>
    </Show>
  );
};

export { AddListFilter, createListFilters, ListFilterChips };
