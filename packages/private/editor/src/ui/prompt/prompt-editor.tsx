import { Editor, Extension } from "@tiptap/core";
import clsx from "clsx";
import { type Component, createEffect, on, onCleanup, onMount, Show } from "solid-js";
import { HardBreak, Paragraph, Text } from "@andesine/document/tiptap";
import type { EditorPeople } from "#editor/client-types";
import { createMentionExtensions } from "#editor/extensions/mentions";
import { TextFieldDocument, TextFieldHistory } from "#editor/extensions/text-field";
import { trackAcceptSwipe } from "#editor/lib/accept-swipe";
import { parsePrompt, type PromptItems, serializePrompt } from "./content";
import { createReferenceExtensions } from "./references";

interface PromptEditorProps {
  class?: string;
  value: string;
  setValue(value: string): void;
  label: string;
  placeholder: string;
  suggestion?: string;
  people: EditorPeople;
  items: PromptItems;
  ref?(element: HTMLElement): void;
  onSubmit(): void;
}

const PromptKeys = Extension.create<{ submit(): void; acceptSuggestion(): boolean }>({
  name: "promptKeys",
  // Before the core keymap, which would split the paragraph.
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      Enter: () => {
        this.options.submit();

        return true;
      },
      Tab: () => this.options.acceptSuggestion()
    };
  }
});

const PromptEditor: Component<PromptEditorProps> = (props) => {
  const serialize = (content: Editor["state"]["doc"]["content"]) => {
    return serializePrompt(content, (id) => props.people.get(id)?.name);
  };
  const createContent = () => parsePrompt(props.value, props.items.get);
  const acceptSuggestion = () => {
    if (props.value || !props.suggestion) return false;

    props.setValue(props.suggestion);

    return true;
  };

  let element: HTMLDivElement | undefined;
  let wrapperElement: HTMLDivElement | undefined;
  let suggestionElement: HTMLSpanElement | undefined;

  onMount(() => {
    const instance: Editor = new Editor({
      element,
      content: { type: "doc", content: [{ type: "paragraph", content: createContent() }] },
      extensions: [
        TextFieldDocument,
        Paragraph,
        Text,
        HardBreak,
        TextFieldHistory,
        ...createMentionExtensions({ people: () => props.people }),
        ...createReferenceExtensions(props.items),
        PromptKeys.configure({
          submit: () => props.onSubmit(),
          acceptSuggestion
        })
      ],
      editorProps: {
        attributes: {
          "class": "min-h-6 select-text break-words outline-none",
          "aria-label": props.label
        },
        // Escape closes what is around the field.
        handleKeyDown: (_, event) => {
          if (event.key !== "Escape") event.stopPropagation();

          return false;
        },
        clipboardTextSerializer: ({ content }) => serialize(content),
        handlePaste: (_, event) => {
          const text = event.clipboardData?.getData("text/plain");

          if (!text) return false;

          return instance.commands.insertContent(parsePrompt(text, props.items.get));
        }
      },
      onUpdate: () => {
        props.setValue(serialize(instance.state.doc.content));
      }
    });
    const moveToEnd = () => {
      instance.commands.setTextSelection(instance.state.doc.content.size - 1);
    };

    moveToEnd();
    props.ref?.(instance.view.dom);

    createEffect(
      on(
        () => props.value,
        (value) => {
          if (value === serialize(instance.state.doc.content)) return;

          instance.commands.setContent(
            { type: "doc", content: [{ type: "paragraph", content: createContent() }] },
            { emitUpdate: false }
          );
          moveToEnd();
        },
        { defer: true }
      )
    );
    onCleanup(
      trackAcceptSwipe(wrapperElement!, {
        getText: () => (props.suggestion && !props.value ? suggestionElement : null),
        accept: acceptSuggestion
      })
    );
    onCleanup(() => instance.destroy());
  });

  return (
    <div
      class={clsx(
        "max-h-48 overflow-y-auto overflow-x-hidden text-base-700 scrollbar-sm",
        props.class
      )}
    >
      <div ref={wrapperElement} class="relative">
        <Show when={!props.value}>
          {/* Above the field, which would take the button's taps. */}
          <span class="pointer-events-none absolute left-0 top-0 z-1 flex max-w-full items-center whitespace-nowrap text-base-400">
            <span ref={suggestionElement} class="min-w-0 truncate">
              {props.suggestion ?? props.placeholder}
            </span>
            <Show when={props.suggestion}>
              <kbd class="ml-1.5 hidden rounded border border-base-200 px-1 font-sans text-xs md:inline">
                Tab
              </kbd>
              <button
                type="button"
                aria-label="Use the suggestion"
                class="pointer-events-auto ml-1.5 rounded-md bg-base-100 px-2 text-sm font-medium leading-6 text-base-700 md:hidden"
                onClick={acceptSuggestion}
              >
                Use
              </button>
            </Show>
          </span>
        </Show>
        <div ref={element} />
      </div>
    </div>
  );
};

export { PromptEditor };
