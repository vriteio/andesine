import {
  type ElementContent,
  ELEMENT_BLOCKS,
  findDisallowedElementBlock
} from "@andesine/document";
import type { EditorView } from "@tiptap/pm/view";
import { Slice, type ResolvedPos } from "@tiptap/pm/model";
import { dropPoint } from "@tiptap/pm/transform";
import type { ElementViews } from "#editor/client-types";
import { addsRejectedChildren } from "#editor/lib/element-content";
import { removesNeededBlocks } from "./structure";

/** Whether the editor's own drag drops at the point, by the element rules that a drop checks. */
const canDrop = (
  view: EditorView,
  coords: { left: number; top: number },
  elementViews?: ElementViews
): boolean => {
  const { dragging, state } = view;
  const position = view.posAtCoords(coords);

  if (!dragging?.slice || !position) return true;

  const target = dropPoint(state.doc, position.pos, dragging.slice) ?? position.pos;
  const tr = state.tr.setMeta("uiEvent", "drop");
  const { from, to } = state.selection;
  // Moved blocks don't drop into themselves, e.g. a callout into its own content.
  const isInsideMoved = dragging.move && target > from && target < to;

  if (isInsideMoved) return false;
  if (getInvalidElementInsertion(state.doc.resolve(target), dragging.slice)) return false;
  if (!elementViews) return true;

  try {
    if (dragging.move) tr.deleteSelection();

    tr.replaceRange(tr.mapping.map(target), tr.mapping.map(target), dragging.slice);
  } catch {
    return false;
  }

  return !addsRejectedChildren(tr, elementViews, true) && !removesNeededBlocks(tr, elementViews);
};
/**
 * A copy within one element's content is that content, not the element around it: the element is
 * defining, so a paste would add a new one, e.g. a callout in a callout. The same goes for the
 * fragment around them, e.g. a copy from an element in a fragment.
 */
const unwrapOpenElements = (slice: Slice): Slice => {
  let current = slice;

  while (
    current.openStart > 0 &&
    current.openEnd > 0 &&
    current.content.childCount === 1 &&
    ["element", "fragment"].includes(current.content.firstChild!.type.name)
  ) {
    current = new Slice(
      current.content.firstChild!.content,
      current.openStart - 1,
      current.openEnd - 1
    );
  }

  return current;
};
const getInvalidElementInsertion = ($position: ResolvedPos, slice: Slice): string | null => {
  const elements: ElementContent[] = [];
  const parentDepth = Math.max(
    0,
    $position.parent.isTextblock ? $position.depth - 1 : $position.depth
  );
  // A paste at or in the title, e.g. with it selected, puts its blocks after the title.
  const startsAtTitle =
    parentDepth === 0 &&
    $position.index(0) === 0 &&
    $position.doc.firstChild?.type.name === "title";
  const parent = $position.node(parentDepth);
  const index = $position.index(parentDepth) + (startsAtTitle ? 1 : 0);
  const endIndex = index + ($position.parent.isTextblock && !startsAtTitle ? 1 : 0);

  let allowed: readonly string[] = ELEMENT_BLOCKS;
  let invalidFragment: string | null = null;

  slice.content.descendants((node, position) => {
    const complete =
      position >= slice.openStart && position + node.nodeSize <= slice.content.size - slice.openEnd;
    const preservesFragment =
      complete &&
      node.type.name === "fragment" &&
      parent.canReplaceWith(index, endIndex, node.type);

    if (preservesFragment) {
      invalidFragment ||= findDisallowedElementBlock(
        node.content.toJSON() || [],
        node.attrs.allowedBlocks || ELEMENT_BLOCKS
      );
      return false;
    }

    if (node.type.name === "element" && complete) {
      elements.push(node.toJSON());
      return false;
    }
  });

  if (invalidFragment) return invalidFragment;

  if (!elements.length) {
    return null;
  }

  for (let depth = $position.depth; depth > 0; depth -= 1) {
    const node = $position.node(depth);
    if (
      node.type.name === "tableCell" ||
      node.type.name === "tableHeader" ||
      node.type.name === "property"
    ) {
      return "element";
    }
    if (node.type.name === "fragment") {
      allowed = node.attrs.allowedBlocks || ELEMENT_BLOCKS;
      break;
    }
  }

  if (parent === $position.doc) {
    let schemaControlled = false;
    parent.forEach((node) => {
      if (["fragment", "property"].includes(node.type.name) && node.attrs.schemaFieldID) {
        schemaControlled = true;
      }
    });
    if (schemaControlled) {
      return "element";
    }
  }
  if (!parent.canReplaceWith(index, endIndex, parent.type.schema.nodes.element)) {
    return "element";
  }
  return findDisallowedElementBlock(elements, allowed);
};

export { canDrop, getInvalidElementInsertion, unwrapOpenElements };
