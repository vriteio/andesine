import { type Editor, Extension, isNodeEmpty } from "@tiptap/core";
import { type EditorState, Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { EditorMode, EditorPrompt } from "#editor/client-types";
import { getSchemaFields } from "#editor/lib/optional-fields";
import {
  cursorKey,
  type CursorState,
  getEmptyEntryText,
  getMenuItemRest,
  getPromptPlace,
  getPromptText,
  getTextEnd
} from "#editor/lib/prompt-line";
import { createGhostTextElement, isGhostTextShown } from "./ghost-text";

interface PromptGhost {
  kind: "prompt" | "hint" | "textEnd" | "menuItem";
  text: string;
}
interface PlaceholderOptions {
  mode: EditorMode;
  prompt?(): EditorPrompt | undefined;
}

const PAUSE_DELAY = 1000;

const getPromptGhost = (
  editor: Editor,
  state: EditorState,
  prompt: EditorPrompt | undefined
): PromptGhost | null => {
  const text = getPromptText(editor, state, prompt);

  if (text) return { kind: "prompt", text };

  const canShow = cursorKey.getState(state)?.isPaused && !isGhostTextShown(state);

  if (!prompt || !canShow) return null;

  const rest = getMenuItemRest(editor, state, prompt.menuItem);

  if (rest) return { kind: "menuItem", text: rest };

  const textEnd = getTextEnd(editor, state, prompt);

  if (!textEnd) return null;

  const space = /\s$/.test(state.selection.$from.parent.textContent) ? "" : " ";

  return { ...textEnd, text: `${space}${textEnd.text}` };
};
const getPlaceholder = (mode: EditorMode, insideFragment: boolean): string => {
  if (mode === "entry") {
    return "Write, type / to add blocks";
  }

  if (insideFragment) {
    return "Add initial content, type / to add blocks";
  }

  return "Type / to add schema properties and fragments";
};
const Placeholder = Extension.create<PlaceholderOptions>({
  name: "placeholder",
  // Before other Escape keys, e.g. of fields.
  priority: 200,
  addOptions() {
    return { mode: "entry" };
  },
  addKeyboardShortcuts() {
    return {
      Escape: ({ editor }) => {
        const prompt = this.options.prompt?.();

        if (!prompt || !getPromptText(editor, editor.state, prompt)) return false;

        prompt.onSkip();

        return true;
      }
    };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;

    return [
      new Plugin<CursorState>({
        key: cursorKey,
        state: {
          init: () => ({ isTyping: false, isPaused: false }),
          apply: (transaction, cursor) => {
            if (transaction.docChanged || transaction.selectionSet) {
              return { isTyping: transaction.docChanged, isPaused: false };
            }

            return { ...cursor, isPaused: transaction.getMeta(cursorKey) ?? cursor.isPaused };
          }
        },
        view: (view) => {
          let shownKey: string | undefined;
          let wasFocused = false;
          let pauseTimer: ReturnType<typeof setTimeout> | undefined;

          return {
            destroy: () => clearTimeout(pauseTimer),
            update: ({ state }, previousState) => {
              const prompt = this.options.prompt?.();
              const isTyped = state.doc !== previousState.doc;
              const isMoved = !state.selection.eq(previousState.selection);

              if (isTyped || isMoved || editor.isFocused !== wasFocused) {
                wasFocused = editor.isFocused;
                clearTimeout(pauseTimer);

                if (prompt && wasFocused) {
                  pauseTimer = setTimeout(() => {
                    view.dispatch(view.state.tr.setMeta(cursorKey, true));
                  }, PAUSE_DELAY);
                }
              }

              const ghost = getPromptGhost(editor, state, prompt);
              const lineID = state.selection.$from.parent.attrs.id;
              const key = `${lineID}:${ghost?.text}`;

              if (!prompt || !ghost || key === shownKey) return;
              if (ghost.kind === "menuItem" || ghost.kind === "textEnd") return;

              const place = getPromptPlace(editor, state) ?? "hint";
              const isEmptyEntry = Boolean(getEmptyEntryText(state, prompt));

              shownKey = key;
              // The answer can change the prompt, which updates the view again.
              queueMicrotask(() => {
                if (place !== "line") prompt.onReplyShown(place);
                else if (isEmptyEntry) prompt.onReplyShown("block");
                else if (lineID) prompt.onShown(lineID);
              });
            }
          };
        },
        props: {
          handleDOMEvents: {
            // Before the / menu and other extensions.
            keydown: (view, event) => {
              // The input method uses the keys, e.g. for Japanese.
              if (view.composing) return false;

              const prompt = this.options.prompt?.();
              const ghost = getPromptGhost(editor, view.state, prompt);
              const isTab = event.key === "Tab" && !event.shiftKey;
              // Also before the ghost shows, for a quick Tab after /.
              const rest = isTab && getMenuItemRest(editor, view.state, prompt?.menuItem);

              if (rest) {
                event.preventDefault();
                view.dispatch(view.state.tr.insertText(rest));

                return true;
              }

              if (event.key === "Escape" && ghost?.kind === "textEnd") {
                event.preventDefault();
                prompt?.onSkip();

                return true;
              }

              if (event.key === "Escape" && cursorKey.getState(view.state)?.isPaused) {
                view.dispatch(view.state.tr.setMeta(cursorKey, false));
              }

              return false;
            }
          },
          decorations: (state) => {
            const desktop = window.matchMedia("(min-width: 768px)").matches;

            if (!editor.isEditable) return null;

            const decorations: Decoration[] = [];
            const emptyDocument = isNodeEmpty(state.doc);
            const { anchor } = state.selection;
            const ghost = getPromptGhost(editor, state, this.options.prompt?.());

            if (ghost) {
              const { kind, text } = ghost;
              const key = kind === "menuItem" ? "Tab" : undefined;

              decorations.push(
                Decoration.widget(anchor, () => createGhostTextElement(text, { key }), {
                  key: `${kind}-${text}`,
                  side: 1
                })
              );
            }

            // The mobile add button takes the place of the placeholders.
            if (!desktop) return DecorationSet.create(state.doc, decorations);

            state.doc.descendants((node, pos) => {
              if (["table", "codeBlock"].includes(node.type.name)) return false;
              if (
                node.type.name === "fragment" &&
                (node.childCount !== 1 || node.firstChild?.type.name !== "paragraph")
              ) {
                return false;
              }

              if (!node.isTextblock || !isNodeEmpty(node)) return true;

              const entryTitle = this.options.mode === "entry" && node.type.name === "title";
              const focused = editor.isFocused && anchor >= pos && anchor <= pos + node.nodeSize;

              if (!entryTitle && !focused) return true;

              // The editor state can still contain the previous document during dispatch.
              const resolvedPosition = state.doc.resolve(pos);

              let insideFragment = false;
              let insideInheritedField = false;

              for (let depth = resolvedPosition.depth; depth > 0; depth -= 1) {
                const parent = resolvedPosition.node(depth);

                if (parent.attrs.inherited) {
                  insideInheritedField = true;
                  break;
                }

                if (parent.type.name === "fragment") {
                  insideFragment = true;
                }
              }

              if (insideInheritedField) return true;

              const addsFields =
                this.options.mode === "entry" &&
                resolvedPosition.depth === 0 &&
                node.type.name === "paragraph" &&
                getSchemaFields(editor).length > 0;

              decorations.push(
                Decoration.node(pos, pos + node.nodeSize, {
                  "class": emptyDocument ? "is-empty is-editor-empty" : "is-empty",
                  ...(addsFields && { "data-field-prompt": "" }),
                  "data-placeholder":
                    node.type.name === "title"
                      ? "New entry"
                      : addsFields
                        ? "Type / to add optional fields"
                        : getPlaceholder(this.options.mode, insideFragment)
                })
              );

              return true;
            });

            return DecorationSet.create(state.doc, decorations);
          }
        }
      })
    ];
  }
});

export { getPromptGhost, Placeholder };
export type { PromptGhost };
