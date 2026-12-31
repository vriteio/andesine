import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import {
  NodeSelection,
  Plugin,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction
} from "@tiptap/pm/state";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import type { ElementStructureItem, ElementViews } from "#editor/client-types";
import { getElementAncestors } from "#editor/lib/element-content";
import {
  alignBlocks,
  createStructureBlock,
  getFixedAttrs,
  getStructure,
  hasPlaceholder,
  isEmptyParagraph,
  MAX_NEW_BLOCKS,
  sameName
} from "#editor/lib/element-structure";
import { getBlockPositions } from "#editor/ui/element-view-drop";

interface FoundElement {
  node: ProseMirrorNode;
  pos: number;
}
interface StructuredElement extends FoundElement {
  structure: ElementStructureItem[];
  ancestors: string[];
}
interface StructureOptions {
  notify?(type: "success" | "error", text: string): void;
  elementViews: ElementViews;
}

// Remote changes and undo keep the content as it is, or each collaborator would add blocks. New IDs
// would make each new element look changed, and fill the ones that the block limit left empty.
const isLocalChange = (transaction: Transaction): boolean => {
  const isIgnored =
    transaction.getMeta(ySyncPluginKey) || transaction.getMeta("__uniqueIDTransaction");

  return transaction.docChanged && !isIgnored;
};
/** The elements with a structure in the top-level blocks that differ from the old document. */
const getChangedElements = (
  oldDoc: ProseMirrorNode,
  doc: ProseMirrorNode,
  elementViews: ElementViews
): StructuredElement[] => {
  const unchanged = new Set(oldDoc.children);
  const elements: StructuredElement[] = [];

  doc.descendants((node, pos) => {
    if (unchanged.has(node)) return false;
    if (node.type.name !== "element") return;

    const ancestors = getElementAncestors(doc, pos);
    const structure = getStructure(elementViews, node.attrs.name, ancestors);

    if (structure) elements.push({ node, pos, structure, ancestors });
  });

  return elements;
};
/** The element as it was before a change; null for a new or renamed one. */
const findOldElement = (
  oldDoc: ProseMirrorNode,
  { attrs }: ProseMirrorNode
): FoundElement | null => {
  const pos = getBlockPositions(oldDoc).get(attrs.id);
  const node = pos === undefined ? null : oldDoc.nodeAt(pos);
  const isSame = node?.type.name === "element" && sameName(node.attrs.name, attrs.name);

  return isSame ? { node, pos: pos! } : null;
};
const isInside = ({ from, to }: Selection, { node, pos }: FoundElement): boolean => {
  return from > pos && to < pos + node.nodeSize;
};
const formatWithoutIDs = (node: ProseMirrorNode): string => {
  return JSON.stringify(node, (key, value) => (key === "id" ? undefined : value));
};
/** Whether the only block is text that doesn't fit, e.g. a slash command. */
const hasOnlyText = (blocks: readonly ProseMirrorNode[], items: Array<number | null>): boolean => {
  const [block] = blocks;

  return (
    blocks.length === 1 &&
    block.type.name === "paragraph" &&
    !isEmptyParagraph(block) &&
    items[0] === null
  );
};
/** Whether needed blocks go and can't come back: a drag, or a shortcut that turns one into text. */
const removesNeededBlocks = (transaction: Transaction, elementViews: ElementViews): boolean => {
  const { before, doc } = transaction;
  const isDrop = transaction.getMeta("uiEvent") === "drop";

  return getChangedElements(before, doc, elementViews).some(({ node, structure }) => {
    const old = findOldElement(before, node);
    const { items, missing } = alignBlocks(node.children, structure);
    const canComeBack = !isDrop && !hasOnlyText(node.children, items);

    if (!old || canComeBack) return false;

    return missing.length > alignBlocks(old.node.children, structure).missing.length;
  });
};
const repairElement = (
  tr: Transaction,
  element: StructuredElement,
  oldState: EditorState,
  state: EditorState,
  elementViews: ElementViews
): void => {
  const { node, pos, structure, ancestors } = element;
  const blocks = node.children;
  const aligned = alignBlocks(blocks, structure);

  // The content rules would refuse the whole repair, also of other elements.
  if (hasOnlyText(blocks, aligned.items)) return;

  const old = findOldElement(oldState.doc, node);
  const oldBlocks = old?.node.children ?? [];
  const oldAligned = alignBlocks(oldBlocks, structure);
  // The clean-up adds the ones that were missing before.
  const taken = aligned.missing.filter((item) => !old || !oldAligned.missing.includes(item));
  const isBlank = hasPlaceholder(node);
  const { items, missing } =
    isBlank && taken.length
      ? { items: [null], missing: alignBlocks([], structure).missing }
      : { items: aligned.items, missing: taken };
  const strays = blocks.flatMap((block, index) => {
    return items[index] === null && isEmptyParagraph(block) ? [index] : [];
  });
  const getPosition = (index: number) => {
    return blocks.slice(0, index).reduce((end, block) => end + block.nodeSize, pos + 1);
  };

  blocks.forEach((block, index) => {
    const item = items[index];
    const attrs = item === null ? null : getFixedAttrs(block, structure[item]);

    // Steps for single attributes keep the selection, e.g. of the element whose props form is open.
    Object.entries(attrs ?? {}).forEach(([name, value]) => {
      tr.setNodeAttribute(tr.mapping.map(getPosition(index)), name, value);
    });
  });

  // One stays as the placeholder.
  if (!missing.length && strays.length === blocks.length) strays.shift();

  strays.forEach((index) => {
    const from = tr.mapping.map(getPosition(index));

    tr.delete(from, from + blocks[index].nodeSize);
  });

  const isCleared = old && isInside(oldState.selection, old);

  if (!missing.length) {
    const isEmptied = !blocks.length && oldBlocks.length > 0;
    const start = tr.mapping.map(pos + 1);

    if (isEmptied) tr.insert(start, tr.doc.type.schema.nodes.paragraph.create());
    if (isEmptied && isCleared) tr.setSelection(TextSelection.create(tr.doc, start + 1));

    return;
  }

  const isNew = isBlank && isInside(state.selection, element);
  const budget = { left: MAX_NEW_BLOCKS };
  const inserted = missing.map((item) => {
    const index = items.findLastIndex((other) => other !== null && other < item) + 1;
    const position = tr.mapping.map(getPosition(index));
    const block = createStructureBlock(
      tr.doc.type.schema,
      structure[item],
      elementViews,
      [node.attrs.name, ...ancestors],
      budget
    );

    tr.insert(position, block);

    return { item, position, block };
  });

  if (!isCleared && !isNew) return;

  const wasEmpty = inserted.every(({ item, block }) => {
    return oldBlocks
      .filter((_, index) => oldAligned.items[index] === item)
      .every((oldBlock) => formatWithoutIDs(oldBlock) === formatWithoutIDs(block));
  });

  // Nothing was left to clear, e.g. Backspace in an empty block; the next one deletes the element.
  if (isCleared && wasEmpty) {
    tr.setSelection(NodeSelection.create(tr.doc, tr.mapping.map(pos)));

    return;
  }

  const [{ position, block }] = inserted;
  const text = Selection.findFrom(tr.doc.resolve(position), 1, true);
  const hasText = text && text.from < position + block.nodeSize;

  tr.setSelection(hasText ? text : NodeSelection.create(tr.doc, position));
};
/** Keeps needed blocks in elements; the content rules refuse the ones that don't fit. */
const createStructurePlugin = ({ elementViews, notify }: StructureOptions): Plugin => {
  return new Plugin({
    filterTransaction(transaction) {
      const isRefused =
        isLocalChange(transaction) && removesNeededBlocks(transaction, elementViews);

      if (isRefused) notify?.("error", "Cannot change: the element around this block needs it.");

      return !isRefused;
    },
    appendTransaction(transactions, oldState, state) {
      if (!transactions.some(isLocalChange)) return null;

      const { tr } = state;

      getChangedElements(oldState.doc, state.doc, elementViews).forEach((element) => {
        repairElement(tr, element, oldState, state, elementViews);
      });

      return tr.docChanged ? tr : null;
    }
  });
};

export { createStructurePlugin, removesNeededBlocks };
