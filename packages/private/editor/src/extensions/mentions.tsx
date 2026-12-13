import clsx from "clsx";
import { Extension, type NodeViewRenderer } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import tippy, { type Instance } from "tippy.js";
import { type Component, createEffect, createRoot, createSignal, For } from "solid-js";
import { render } from "solid-js/web";
import { Button, Card } from "@andesine/components";
import type { EditorPeople, EditorPerson } from "#editor/client-types";
import { EDITOR_MENU_Z_INDEX } from "#editor/ui/constants";
import { MARK_CLASSES } from "#editor/ui/comments/comment-text";
import { PersonIcon } from "#editor/ui/people";

interface MentionsOptions {
  people(): EditorPeople | undefined;
}
interface MentionMenuProps {
  people: EditorPerson[];
  selected: number;
  select(index: number): void;
}

const MAX_RESULTS = 8;
const mentionsPluginKey = new PluginKey("mentions");

const filterPeople = (people: EditorPerson[], query: string): EditorPerson[] => {
  const lowerCaseQuery = query.toLowerCase();

  return people
    .filter(({ name }) => name.toLowerCase().includes(lowerCaseQuery))
    .slice(0, MAX_RESULTS);
};
const MentionMenu: Component<MentionMenuProps> = (props) => {
  return (
    <Card class="m-0 w-56 bg-base-0 px-1 py-1" data-menu shade>
      <For
        each={props.people}
        fallback={<div class="px-2 py-1 text-sm text-base-400">No people found</div>}
      >
        {(person, index) => (
          <Button
            variant="ghost"
            hover={false}
            class={clsx(
              "flex w-full items-center justify-start gap-1 py-0.5 pl-1",
              props.selected === index() && "bg-gradient-to-r from-base-500/10 to-transparent"
            )}
            onPointerDown={(event) => {
              event.preventDefault();
              props.select(index());
            }}
          >
            <PersonIcon image={person.image} />
            <span class="truncate">{person.name}</span>
          </Button>
        )}
      </For>
    </Card>
  );
};
/** Shows a mention as `@Name`, updated when the people load. */
const createMentionView = (people: () => EditorPeople | undefined): NodeViewRenderer => {
  return ({ node }) => {
    const dom = document.createElement("span");

    dom.dataset.type = "mention";
    dom.className = MARK_CLASSES.mention;

    const dispose = createRoot((dispose) => {
      createEffect(() => {
        dom.textContent = `@${people()?.get(node.attrs.id)?.name ?? "Unknown"}`;
      });

      return dispose;
    });

    return { dom, destroy: dispose };
  };
};
/** Mentions people with `@`, in paragraphs; before keymaps, so Enter picks a person. */
const Mentions = Extension.create<MentionsOptions>({
  name: "mentions",
  priority: 1100,
  addOptions() {
    return { people: () => undefined };
  },
  addProseMirrorPlugins() {
    const { people } = this.options;

    return [
      Suggestion<EditorPerson>({
        pluginKey: mentionsPluginKey,
        char: "@",
        editor: this.editor,
        allow: ({ state }) => {
          return Boolean(people()?.list) && state.selection.$from.parent.type.name === "paragraph";
        },
        // The menu filters the people itself, so it updates when they load.
        items: () => [],
        command: ({ editor, range, props }) => {
          editor
            .chain()
            .focus()
            .insertContentAt(range, [
              { type: "mention", attrs: { id: props.id } },
              { type: "text", text: " " }
            ])
            .run();
        },
        render: () => {
          const [suggestion, setSuggestion] = createSignal<SuggestionProps<EditorPerson> | null>(
            null
          );
          const [selected, setSelected] = createSignal(0);
          const results = () => filterPeople(people()?.list?.() ?? [], suggestion()?.query ?? "");
          const select = (index: number) => {
            const person = results()[index];

            if (person) suggestion()?.command(person);
          };

          let popup: Instance | null = null;
          let unmount: (() => void) | null = null;

          return {
            onStart: (props) => {
              const element = document.createElement("div");

              setSuggestion(props);
              setSelected(0);
              unmount = render(
                () => <MentionMenu people={results()} selected={selected()} select={select} />,
                element
              );
              popup = tippy(document.body, {
                getReferenceClientRect: () => suggestion()?.clientRect?.() ?? new DOMRect(),
                appendTo: () => document.body,
                content: element,
                duration: 0,
                zIndex: EDITOR_MENU_Z_INDEX.slashMenu,
                showOnCreate: true,
                interactive: true,
                trigger: "manual",
                placement: "bottom-start"
              });
            },
            onUpdate: (props) => {
              setSuggestion(props);
              setSelected(0);
              popup?.popperInstance?.forceUpdate();
            },
            onKeyDown: ({ event }) => {
              const count = results().length;
              const isOpen = count > 0 && popup?.state.isShown;

              if (event.key === "Escape") {
                popup?.hide();

                return true;
              }

              if (!isOpen) return false;

              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                const step = event.key === "ArrowDown" ? 1 : -1;

                setSelected((index) => (index + step + count) % count);

                return true;
              }

              if (event.key !== "Enter" && event.key !== "Tab") return false;

              select(selected());

              return true;
            },
            onExit: () => {
              popup?.destroy();
              unmount?.();
              popup = null;
              unmount = null;
            }
          };
        }
      })
    ];
  }
});

export { createMentionView, Mentions };
