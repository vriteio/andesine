import type { Editor } from "@tiptap/core";
import { GapCursor } from "@tiptap/pm/gapcursor";
import { NodeSelection, Plugin, Selection, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import type { ResolvedPos } from "@tiptap/pm/model";
import {
  activateSelectedBlock,
  findNextStop,
  getGapAt,
  getSelectedBlock,
  isBlockStop,
  isShown,
  leaveBlock,
  moveToStop,
  selectStop
} from "#editor/ui/keyboard-stops";

/** Whether the element at the position shows an extension view, not its tag. */
const showsView = (view: EditorView, pos: number): boolean => {
  const dom = view.nodeDOM(pos);

  return (
    dom instanceof HTMLElement &&
    Boolean(dom.querySelector(":scope > [data-element-view]:not([hidden])"))
  );
};
/** The nearest text in the direction that's shown, not e.g. in an empty folder's hidden content. */
const findShownText = (view: EditorView, $from: ResolvedPos, dir: number): Selection | null => {
  const isShownText = (found: Selection) => isShown(view.nodeDOM(found.$from.before()));

  let found = Selection.findFrom($from, dir, true);

  while (found && !isShownText(found)) {
    const $next = $from.doc.resolve(dir > 0 ? found.$from.after() : found.$from.before());

    found = Selection.findFrom($next, dir, true);
  }

  return found;
};
/** The gap cursor at a click in the space between two blocks, e.g. the margin between callouts. */
const findGapAtClick = (view: EditorView, event: MouseEvent): GapCursor | null => {
  const parent = event.target instanceof HTMLElement ? event.target : null;
  const children = parent ? Array.from(parent.children) : [];
  const index = children.findIndex((child) => child.getBoundingClientRect().top > event.clientY);
  const isBetween =
    index > 0 && children[index - 1].getBoundingClientRect().bottom <= event.clientY;

  if (!parent || !isBetween) return null;

  try {
    return getGapAt(view, view.posAtDOM(parent, index));
  } catch {
    return null;
  }
};
/** A view lays out its content, e.g. as a grid; a gap cursor in it moves to the next shown text. */
const createViewGapPlugin = (editor: Editor): Plugin => {
  return new Plugin({
    appendTransaction(_transactions, oldState, newState) {
      const { selection } = newState;
      const { $head } = selection;
      const isInView =
        selection instanceof GapCursor &&
        $head.depth > 0 &&
        $head.parent.type.name === "element" &&
        showsView(editor.view, $head.before());

      if (!isInView) return null;

      const dir = selection.head >= oldState.selection.head ? 1 : -1;
      const text =
        findShownText(editor.view, $head, dir) ?? findShownText(editor.view, $head, -dir);

      return text ? newState.tr.setSelection(text).scrollIntoView() : null;
    }
  });
};
/** The arrow keys, Enter, Space and Escape around and in elements, and blocks without text. */
const handleElementKeys = (editor: Editor, view: EditorView, event: KeyboardEvent): boolean => {
  const { selection, doc } = view.state;
  const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
  const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
  const direction = horizontal ? (forward ? "right" : "left") : forward ? "down" : "up";
  const dir = forward ? 1 : -1;
  const selected = getSelectedBlock(editor);
  const hasModifier = event.shiftKey || event.altKey || event.ctrlKey || event.metaKey;

  if (!view.editable || event.isComposing || event.defaultPrevented || hasModifier) {
    return false;
  }

  // On a selected block stop, e.g. a tab reached with the arrow keys: Enter or Space.
  if (activateSelectedBlock(editor, event.key)) return true;

  if (selected && event.key === "Escape") return leaveBlock(editor, selected.pos);

  if (!forward && event.key !== "ArrowUp" && event.key !== "ArrowLeft") return false;

  // The arrow keys stop on blocks without text too, e.g. file rows, as block selections.
  if (selected) {
    const stop = findNextStop(editor, { ...selected, block: true }, dir);
    const from = forward ? selected.pos + selected.node.nodeSize : selected.pos;

    if (stop) moveToStop(editor, from, stop, dir);

    return true;
  }

  const isAtTextEdge =
    selection instanceof TextSelection &&
    selection.empty &&
    selection.$head.depth > 0 &&
    view.endOfTextblock(direction);
  const next = isAtTextEdge
    ? findNextStop(editor, { pos: selection.$head.before(), block: false }, dir)
    : null;

  if (next?.kind === "block") {
    const from = forward ? selection.$head.after() : selection.$head.before();

    return moveToStop(editor, from, next, dir);
  }

  // Elements with a view keep it; the native caret moves through their content.
  if (selection instanceof NodeSelection && selection.node.type.name === "element") {
    if (showsView(view, selection.from)) return false;

    return editor.commands.editElement(selection.from, false, forward ? "start" : "end");
  }
  if (!selection.empty) return false;

  let $position = selection.$head;

  if (selection instanceof TextSelection) {
    if (!$position.depth || !view.endOfTextblock(direction)) return false;

    $position = doc.resolve(forward ? $position.after() : $position.before());
  }

  const adjacent = forward ? $position.nodeAfter : $position.nodeBefore;

  if (adjacent?.type.name === "element") {
    const pos = forward ? $position.pos : $position.pos - adjacent.nodeSize;
    // From a gap, onto the view's own UI first, as from the text before it.
    const entersBlockStop = forward && selection instanceof GapCursor && isBlockStop(editor, pos);

    if (entersBlockStop) {
      return selectStop(editor, { pos, node: adjacent, kind: "block" }, dir);
    }
    if (showsView(view, pos)) return false;

    return editor.commands.editElement(pos, false, forward ? "start" : "end");
  }

  const leavesElement = !forward && !adjacent && $position.parent.type.name === "element";

  if (leavesElement && !showsView(view, $position.before())) {
    return editor.commands.editElement($position.before(), false, "end");
  }
  return false;
};

export { createViewGapPlugin, findGapAtClick, handleElementKeys, showsView };
