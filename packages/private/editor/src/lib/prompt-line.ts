import type { Editor } from "@tiptap/core";
import { type EditorState, PluginKey } from "@tiptap/pm/state";
import type { ResolvedPos } from "@tiptap/pm/model";
import type { EditorPrompt } from "#editor/client-types";
import { getSchemaFields } from "./optional-fields";

interface CursorState {
  isTyping: boolean;
  isPaused: boolean;
}

interface TextEnd {
  kind: "hint" | "textEnd";
  text: string;
}

type PromptPlace = "line" | "block";

const cursorKey = new PluginKey<CursorState>("promptCursor");
const LEAVABLE_BLOCKS = ["listItem", "taskItem", "blockquote"];

const getPlace = (editor: Editor, $pos: ResolvedPos): PromptPlace | null => {
  const isDesktop = window.matchMedia("(min-width: 768px)").matches;

  if (!editor.isEditable || !editor.isFocused || !isDesktop || !$pos.depth) return null;

  const type = $pos.parent.type.name;
  const container = $pos.node(-1);
  const isInField = container.type.name === "fragment" && !container.attrs.inherited;
  const isInEntry = container.type.name === "doc" && getSchemaFields(editor).length === 0;

  if (type === "heading" || LEAVABLE_BLOCKS.includes(container.type.name)) return "block";

  return type === "paragraph" && (isInField || isInEntry) ? "line" : null;
};
const isInList = ($pos: ResolvedPos): boolean => {
  return LEAVABLE_BLOCKS.includes($pos.node(-1).type.name);
};
const isNextItem = ($pos: ResolvedPos): boolean => {
  if (!isInList($pos)) return false;

  return $pos.index(-1) > 0 || ($pos.node(-1).type.name !== "blockquote" && $pos.index(-2) > 0);
};
const getPromptPlace = (editor: Editor, { selection }: EditorState): PromptPlace | null => {
  const { $from, empty } = selection;

  return empty && $from.parent.content.size === 0 ? getPlace(editor, $from) : null;
};
const getEmptyEntryText = ({ doc }: EditorState, prompt: EditorPrompt): string | undefined => {
  return doc.textContent === doc.firstChild?.textContent ? prompt.emptyEntryText : undefined;
};
const getPromptText = (
  editor: Editor,
  state: EditorState,
  prompt: EditorPrompt | undefined
): string | undefined => {
  const place = prompt && getPromptPlace(editor, state);

  if (!place) return undefined;

  return place === "line"
    ? (getEmptyEntryText(state, prompt) ?? prompt.text)
    : prompt.getBlockText(isNextItem(state.selection.$from));
};
const getLineText = (editor: Editor, { selection }: EditorState): string | null => {
  const { $from, empty } = selection;
  const isLineEnd =
    empty && $from.parentOffset > 0 && $from.parentOffset === $from.parent.content.size;

  return isLineEnd && getPlace(editor, $from) ? $from.parent.textContent : null;
};
const getMenuItemRest = (editor: Editor, state: EditorState, item = ""): string => {
  const line = getLineText(editor, state);
  const query = line?.startsWith("/") ? line.slice(1) : null;
  const isStart = query !== null && item.toLowerCase().startsWith(query.toLowerCase());

  return isStart ? item.slice(query.length) : "";
};
const getTextEnd = (editor: Editor, state: EditorState, prompt: EditorPrompt): TextEnd | null => {
  const { $from, empty } = state.selection;
  const text = $from.parent.textContent;
  const isInText = empty && text && !text.startsWith("/") && getPlace(editor, $from);

  if (!isInText) return null;

  const isHintPlace = cursorKey.getState(state)?.isTyping && getLineText(editor, state);
  const hint = isHintPlace && prompt.getHint(isInList($from));

  if (hint) return { kind: "hint", text: hint };

  const textEnd = prompt.getTextEnd(isInList($from));

  return textEnd ? { kind: "textEnd", text: textEnd } : null;
};
const isPromptFirst = (
  editor: Editor,
  state: EditorState,
  prompt: EditorPrompt | undefined
): boolean => {
  if (!prompt) return false;
  if (getPromptText(editor, state, prompt)) return true;

  return !cursorKey.getState(state)?.isTyping && Boolean(getTextEnd(editor, state, prompt));
};

export {
  cursorKey,
  getEmptyEntryText,
  getMenuItemRest,
  getPromptPlace,
  getPromptText,
  getTextEnd,
  isPromptFirst
};
export type { CursorState };
