import type { SuggestionOptions, SuggestionProps } from "@tiptap/suggestion";
import { type Component, createSignal } from "solid-js";
import { render } from "solid-js/web";
import tippy, { type Instance } from "tippy.js";
import { getMenuContainer } from "#editor/lib";
import { EDITOR_MENU_Z_INDEX } from "./constants";
import { handleListKey } from "./suggestion-list";

interface SuggestionMenuListProps<Item> {
  items: Item[];
  selected: number;
  setSelected(index: number): void;
  select(index: number): void;
}
interface SuggestionMenuOptions<Item> {
  getItems(query: string): Item[];
  list: Component<SuggestionMenuListProps<Item>>;
}

const createSuggestionMenu = <Item,>({
  getItems,
  list: List
}: SuggestionMenuOptions<Item>): SuggestionOptions<Item>["render"] => {
  return () => {
    const [suggestion, setSuggestion] = createSignal<SuggestionProps<Item> | null>(null);
    const [selected, setSelected] = createSignal(0);
    const query = () => suggestion()?.query ?? "";
    const results = () => getItems(query());
    const select = (index: number) => {
      const item = results()[index];

      if (item) suggestion()?.command(item);
    };

    let popup: Instance | null = null;
    let unmount: (() => void) | null = null;

    // Text that goes on without a match isn't a search.
    const updateVisibility = () => {
      if (!results().length && /\s/.test(query())) popup?.hide();
      else popup?.show();
    };

    return {
      onStart: (props) => {
        const element = document.createElement("div");

        setSuggestion(props);
        setSelected(0);
        unmount = render(
          () => (
            <List
              items={results()}
              selected={selected()}
              setSelected={setSelected}
              select={select}
            />
          ),
          element
        );
        popup = tippy(document.body, {
          getReferenceClientRect: () => suggestion()?.clientRect?.() ?? new DOMRect(),
          appendTo: () => getMenuContainer(props.editor.view.dom),
          content: element,
          duration: 0,
          zIndex: EDITOR_MENU_Z_INDEX.suggestionMenu,
          interactive: true,
          trigger: "manual",
          placement: "bottom-start"
        });
        updateVisibility();
      },
      onUpdate: (props) => {
        setSuggestion(props);
        setSelected(0);
        updateVisibility();
        popup?.popperInstance?.forceUpdate();
      },
      onKeyDown: ({ event }) => {
        const count = results().length;
        const isShown = popup?.state.isShown;

        // Escape ends the suggestion, and must not reach the comment's popover.
        if (event.key === "Escape") {
          if (isShown) event.stopPropagation();

          return true;
        }

        if (!isShown) return false;

        return handleListKey(event, { count, selected: selected(), setSelected, select });
      },
      onExit: () => {
        popup?.destroy();
        unmount?.();
        popup = null;
        unmount = null;
      }
    };
  };
};

export { createSuggestionMenu };
