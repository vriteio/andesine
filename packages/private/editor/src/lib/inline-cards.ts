import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";

const HOVER_SHOW_DELAY = 300;
const HOVER_HIDE_DELAY = 150;
/** In and out, in ms; the cards' transitions use the same. */
const CARD_DURATION: [number, number] = [150, 100];

let hideHoverCard: (() => void) | null = null;

const isCursorInLink = (editor: Editor): boolean => {
  const { selection } = editor.state;
  const isCodeBlock = selection.$from.parent.type.name === "codeBlock";

  return editor.isEditable && selection.empty && !isCodeBlock && editor.isActive("link");
};
/** A link's or mention's card shows for the selection, so no other card shows on hover. */
const hasActiveInlineCard = (editor: Editor): boolean => {
  const { selection } = editor.state;
  const isMentionSelected =
    selection instanceof NodeSelection && selection.node.type.name === "mention";

  return isMentionSelected || isCursorInLink(editor);
};
/** Hides the shown hover card at once, as another one shows; one hover card shows at a time. */
const takeHoverCard = (hide: () => void): void => {
  if (hideHoverCard !== hide) hideHoverCard?.();

  hideHoverCard = hide;
};
const releaseHoverCard = (hide: () => void): void => {
  if (hideHoverCard === hide) hideHoverCard = null;
};

export {
  CARD_DURATION,
  HOVER_HIDE_DELAY,
  HOVER_SHOW_DELAY,
  hasActiveInlineCard,
  isCursorInLink,
  releaseHoverCard,
  takeHoverCard
};
