import { Editor, Extension } from "@tiptap/core";
import clsx from "clsx";
import { type Component, createEffect, on, onCleanup, onMount, Show } from "solid-js";
import { HardBreak, Paragraph, Text } from "@andesine/document/tiptap";
import type { EditorPeople } from "#editor/client-types";
import { createMentionExtensions } from "#editor/extensions/mentions";
import { TextFieldDocument, TextFieldHistory } from "#editor/extensions/text-field";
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

  let element: HTMLDivElement | undefined;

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
          acceptSuggestion: () => {
            if (props.value || !props.suggestion) return false;

            props.setValue(props.suggestion);

            return true;
          }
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
    onCleanup(() => instance.destroy());
  });

  return (
    <div
      class={clsx(
        "max-h-48 overflow-y-auto overflow-x-hidden text-base-700 scrollbar-sm",
        props.class
      )}
    >
      <div class="relative">
        <Show when={!props.value}>
          <span class="pointer-events-none absolute left-0 top-0 whitespace-nowrap text-base-400">
            {props.suggestion ?? props.placeholder}
            <Show when={props.suggestion}>
              <kbd class="ml-1.5 rounded border border-base-200 px-1 font-sans text-xs">Tab</kbd>
            </Show>
          </span>
        </Show>
        <div ref={element} />
      </div>
    </div>
  );
};

export { PromptEditor };
