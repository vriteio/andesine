import { type Editor, Extension, type NodeViewRenderer } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion from "@tiptap/suggestion";
import tippy, { type Instance } from "tippy.js";
import { createEffect, createRoot, createSignal, onCleanup, Show } from "solid-js";
import { render } from "solid-js/web";
import { Mention } from "@andesine/document/tiptap";
import type { EditorPeople, EditorPerson } from "#editor/client-types";
import {
  CARD_DURATION,
  HOVER_HIDE_DELAY,
  HOVER_SHOW_DELAY,
  getMenuContainer,
  hasActiveInlineCard,
  releaseHoverCard,
  takeHoverCard
} from "#editor/lib";
import { EDITOR_MENU_Z_INDEX } from "#editor/ui/constants";
import { MARK_CLASSES } from "#editor/ui/comments/comment-text";
import { filterPeople, MentionCard, MentionLabel, PeopleList } from "#editor/ui/people";
import { createSuggestionMenu } from "#editor/ui/suggestion-menu";

interface MentionsOptions {
  people(): EditorPeople | undefined;
  onAssistant?(editor: Editor): void;
}

const MENTION_VIEW_CLASS =
  "group/mention cursor-pointer transition-colors media-mouse:hover:bg-base-950/5 dark:media-mouse:hover:bg-base-950/10 data-[selected]:!bg-tertiary/10 data-[selected]:text-tertiary dark:data-[selected]:!bg-tertiary/20";
const mentionsPluginKey = new PluginKey("mentions");

/**
 * Shows a mention as `@Name`, updated when the people load. On hover, or while selected, a card
 * shows the person, as a link's details, and can change them.
 */
const createMentionView = ({ people, onAssistant }: MentionsOptions): NodeViewRenderer => {
  return ({ node, editor, getPos }) => {
    const dom = document.createElement("span");
    const person = () => people()?.get(node.attrs.id);
    const [hovered, setHovered] = createSignal(false);
    const [selected, setSelected] = createSignal(false);
    const [editing, setEditing] = createSignal(false);
    const [rendered, setRendered] = createSignal(false);
    // Checked on each show, as the editor turns read-only, e.g. during a sync.
    const [editable, setEditable] = createSignal(editor.isEditable);
    const shown = () => hovered() || selected() || editing();
    const mentionable = () => {
      return (people()?.list?.() ?? []).filter(({ assistant }) => !assistant || !onAssistant);
    };
    const list = () => (editable() && people()?.list ? mentionable : undefined);
    const unmountLabel = render(() => <MentionLabel name={person()?.name} />, dom);
    const replace = (chosen: EditorPerson) => {
      const position = getPos();

      if (!editor.isEditable) return;

      setEditing(false);
      editor.commands.focus();

      if (typeof position !== "number" || chosen.id === node.attrs.id) return;

      editor.view.dispatch(
        editor.state.tr.setNodeMarkup(position, undefined, { ...node.attrs, id: chosen.id })
      );
    };
    const back = () => {
      setEditing(false);
      editor.commands.focus();
    };
    // Without the animation, e.g. as another mention's or link's card shows.
    const hideHoverNow = () => {
      clearTimeout(showTimer);
      clearTimeout(leaveTimer);
      popup?.setProps({ duration: 0 });
      setHovered(false);
      popup?.setProps({ duration: CARD_DURATION });
    };
    // After a moment, so the pointer can move from the mention into the card.
    const leave = () => {
      clearTimeout(showTimer);
      clearTimeout(leaveTimer);
      leaveTimer = window.setTimeout(() => setHovered(false), HOVER_HIDE_DELAY);
    };
    // After a moment, so passing over mentions shows no cards.
    const enter = () => {
      clearTimeout(leaveTimer);

      if (hovered() || hasActiveInlineCard(editor)) return;

      takeHoverCard(hideHoverNow);
      clearTimeout(showTimer);
      showTimer = window.setTimeout(() => setHovered(true), HOVER_SHOW_DELAY);
    };
    // A card shown for the selection, e.g. a link's, hides this one's hover card.
    const handleSelectionUpdate = () => {
      if (hasActiveInlineCard(editor)) setHovered(false);
    };

    let popup: Instance | null = null;
    let showTimer: number | undefined;
    let leaveTimer: number | undefined;

    const disposeCard = createRoot((dispose) => {
      const element = (
        <div
          // A comment menu too, so a press in it keeps the comment's draft and focus.
          data-comment-menu
          onMouseEnter={() => clearTimeout(leaveTimer)}
          onMouseLeave={leave}
        >
          {/* Kept while hiding, for the animation; rendered on the first show. */}
          <Show when={rendered() && person()}>
            {(shownPerson) => (
              <MentionCard
                person={shownPerson()}
                people={list()}
                editing={editing()}
                edit={() => setEditing(true)}
                back={back}
                select={replace}
              />
            )}
          </Show>
        </div>
      ) as HTMLElement;

      createEffect(() => {
        if (!shown() || !person()) {
          popup?.hide();

          return;
        }

        setRendered(true);
        setEditable(editor.isEditable);
        popup ??= tippy(dom, {
          animation: "inline-card",
          appendTo: () => getMenuContainer(dom),
          content: element,
          duration: CARD_DURATION,
          hideOnClick: false,
          interactive: true,
          offset: [0, 6],
          placement: "bottom-start",
          trigger: "manual",
          zIndex: EDITOR_MENU_Z_INDEX.bubbleMenu
        });
        popup.show();
      });
      createEffect(() => {
        if (!editing()) return;

        const handlePointerDown = (event: PointerEvent) => {
          const target = event.target instanceof Node ? event.target : null;
          const isOutside = !element.contains(target) && !dom.contains(target);

          if (isOutside) setEditing(false);
        };

        document.addEventListener("pointerdown", handlePointerDown, true);
        onCleanup(() => document.removeEventListener("pointerdown", handlePointerDown, true));
      });

      return dispose;
    });

    dom.dataset.type = "mention";
    dom.className = `${MARK_CLASSES.mention} ${MENTION_VIEW_CLASS}`;
    dom.addEventListener("mouseenter", enter);
    dom.addEventListener("mouseleave", leave);
    editor.on("selectionUpdate", handleSelectionUpdate);

    return {
      dom,
      selectNode: () => {
        dom.dataset.selected = "";
        setSelected(true);
      },
      deselectNode: () => {
        delete dom.dataset.selected;
        setSelected(false);
      },
      destroy: () => {
        clearTimeout(showTimer);
        clearTimeout(leaveTimer);
        releaseHoverCard(hideHoverNow);
        editor.off("selectionUpdate", handleSelectionUpdate);
        popup?.destroy();
        disposeCard();
        unmountLabel();
      }
    };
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
    const { people, onAssistant } = this.options;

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
          if (props.assistant && onAssistant) {
            editor.commands.deleteRange(range);
            onAssistant(editor);

            return;
          }

          editor
            .chain()
            .focus()
            .insertContentAt(range, [
              { type: "mention", attrs: { id: props.id } },
              { type: "text", text: " " }
            ])
            .run();
        },
        render: createSuggestionMenu({
          getItems: (query) => filterPeople(people()?.list?.() ?? [], query),
          list: (props) => (
            <PeopleList
              class="w-56"
              people={props.items}
              selected={props.selected}
              setSelected={props.setSelected}
              select={props.select}
            />
          )
        })
      })
    ];
  }
});

const createMentionExtensions = (options: MentionsOptions) => {
  return [
    Mention.extend({ addNodeView: () => createMentionView(options) }),
    Mentions.configure(options)
  ];
};

export { createMentionExtensions, MENTION_VIEW_CLASS };
