import { formatElement, parseElement, type ElementData } from "@andesine/document";
import { createTable } from "@tiptap/extension-table";
import type { Node as ProseMirrorNode, Schema } from "@tiptap/pm/model";
import type {
  ElementFixedValues,
  ElementStructureBlock,
  ElementStructureItem,
  ElementViews
} from "#editor/client-types";

/** A block by its type, also one that doesn't exist yet, e.g. a slash menu item's. */
interface BlockKind {
  block: string;
  element?: string;
  /** An existing block's attributes, or an element's props. */
  values?: Record<string, unknown>;
}
interface FixedChoice {
  fixed: ElementFixedValues;
  defaults?: Record<string, unknown>;
}
interface StructureAlignment {
  /** Each block's item in the structure; null for one that doesn't fit. */
  items: Array<number | null>;
  /** The items without a block that aren't optional. */
  missing: number[];
}
interface NewElement {
  name: string;
  props?: Record<string, unknown>;
  /** Null for a self-closing element. */
  blocks: ProseMirrorNode[] | null;
}
/** Shared by all the blocks that one change adds. */
interface BlockBudget {
  left: number;
}

// Structures of nested elements can need any number of blocks; the clean-up adds more.
const MAX_NEW_BLOCKS = 200;
const RESERVED_ATTRS = new Set(["id", "assetID"]);

const sameName = (left: string, right: string): boolean => {
  return left.toLowerCase() === right.toLowerCase();
};
const toKind = (node: ProseMirrorNode): BlockKind => {
  return node.type.name === "element"
    ? { block: "element", element: node.attrs.name, values: node.attrs.props }
    : { block: node.type.name, values: node.attrs };
};
const getChoices = (item: ElementStructureItem): ElementStructureBlock[] => {
  return "oneOf" in item ? item.oneOf : [item];
};
/** The item's choices of the block's type, with the values that they set on it. */
const getFixedChoices = (
  item: ElementStructureItem,
  { block, element, values = {} }: BlockKind
): FixedChoice[] => {
  return getChoices(item).flatMap((choice): FixedChoice[] => {
    if ("element" in choice) {
      const { props: fixed = {}, defaults } = choice;

      return element && sameName(choice.element, element) ? [{ fixed, defaults }] : [];
    }

    if (choice.block !== block) return [];

    const supported = Object.entries(choice.attrs ?? {}).filter(([name]) => {
      return Object.hasOwn(values, name) && !RESERVED_ATTRS.has(name);
    });

    return [{ fixed: Object.fromEntries(supported) }];
  });
};
const hasFixedValues = ({ fixed, defaults }: FixedChoice, { values }: BlockKind): boolean => {
  if (!values) return true;

  return Object.entries(fixed).every(([name, value]) => {
    // Without the element's view, e.g. while its extension starts, the default is unknown.
    if (values[name] === undefined && !defaults) return true;

    return (values[name] ?? defaults?.[name]) === value;
  });
};
/** 0 for a block that fits as it is, 1 for one that needs other values, Infinity for other types. */
const getFitCost = (item: ElementStructureItem, kind: BlockKind): number => {
  const choices = getFixedChoices(item, kind);

  if (!choices.length) return Infinity;

  return choices.some((choice) => hasFixedValues(choice, kind)) ? 0 : 1;
};
/** The fixed values that the block can't have otherwise in the item, also with a `oneOf`. */
const getSharedValues = (item: ElementStructureItem, kind: BlockKind): ElementFixedValues => {
  const [first, ...others] = getFixedChoices(item, kind);

  return Object.fromEntries(
    Object.entries(first?.fixed ?? {}).filter(([name, value]) => {
      return others.every(({ fixed }) => fixed[name] === value);
    })
  );
};
const createElementAttrs = (data: ElementData): Record<string, unknown> => {
  const source = formatElement(data);

  return { ...parseElement(source), source };
};
/** The attributes to change for the item's fixed values; null for a block that has them. */
const getFixedAttrs = (
  node: ProseMirrorNode,
  item: ElementStructureItem
): Record<string, unknown> | null => {
  const kind = toKind(node);
  const { name, props, selfClosing } = node.attrs;

  if (getFitCost(item, kind) !== 1) return null;

  const [{ fixed }] = getFixedChoices(item, kind);

  return kind.element
    ? createElementAttrs({ name, props: { ...props, ...fixed }, selfClosing })
    : fixed;
};
const setFixedValues = (node: ProseMirrorNode, item: ElementStructureItem): ProseMirrorNode => {
  const attrs = getFixedAttrs(node, item);

  return attrs ? node.type.create({ ...node.attrs, ...attrs }, node.content, node.marks) : node;
};
const isEmptyParagraph = (node: ProseMirrorNode): boolean => {
  return node.type.name === "paragraph" && !node.content.size;
};
/** An only empty paragraph holds the cursor of an element without blocks. */
const hasPlaceholder = (node: ProseMirrorNode): boolean => {
  return node.childCount === 1 && isEmptyParagraph(node.firstChild!);
};
/**
 * Puts as many blocks as possible in the structure, in order, then leaves as few items missing, then
 * changes as few values.
 */
const alignStructure = (
  blocks: BlockKind[],
  structure: ElementStructureItem[]
): StructureAlignment => {
  const missingCost = blocks.length + 1;
  const unfitCost = (structure.length + 1) * missingCost;
  const createCosts = () => {
    return structure.map(() => new Array<number>(blocks.length + 1).fill(0));
  };
  // The least cost of the blocks from `b` in the items from `i`, before and after `i` has a block.
  const open = [
    ...createCosts(),
    Array.from({ length: blocks.length + 1 }, (_, b) => (blocks.length - b) * unfitCost)
  ];
  const filled = createCosts();
  const items: Array<number | null> = [];
  const missing: number[] = [];

  let block = 0;
  let item = 0;
  let isFilled = false;

  for (let i = structure.length - 1; i >= 0; i -= 1) {
    const { optional, repeat } = structure[i];

    for (let b = blocks.length; b >= 0; b -= 1) {
      const next = open[i + 1][b];
      const hasBlock = b < blocks.length;
      const takeCost = hasBlock ? getFitCost(structure[i], blocks[b]) + filled[i][b + 1] : Infinity;

      filled[i][b] = Math.min(
        next,
        repeat ? takeCost : Infinity,
        hasBlock ? unfitCost + filled[i][b + 1] : Infinity
      );
      open[i][b] = Math.min(
        next + (optional ? 0 : missingCost),
        takeCost,
        hasBlock ? unfitCost + open[i][b + 1] : Infinity
      );
    }
  }

  while (block < blocks.length || item < structure.length) {
    const current = structure.at(item);
    const cost = (isFilled ? filled : open)[item][block];
    const skipCost = isFilled || current?.optional ? 0 : missingCost;
    const canTake = current && block < blocks.length && (!isFilled || current.repeat);
    const takes = canTake && cost === getFitCost(current, blocks[block]) + filled[item][block + 1];
    const canSkip = current && cost === open[item + 1][block] + skipCost;

    if (takes) {
      items.push(item);
      isFilled = true;
      block += 1;
    } else if (canSkip) {
      if (skipCost) missing.push(item);

      item += 1;
      isFilled = false;
    } else {
      items.push(null);
      block += 1;
    }
  }

  return { items, missing };
};
const alignBlocks = (
  blocks: readonly ProseMirrorNode[],
  structure: ElementStructureItem[]
): StructureAlignment => {
  return alignStructure(blocks.map(toKind), structure);
};
/** Whether new blocks fit in place of the ones from `from` to `to`, and leave nothing missing. */
const canReplaceBlocks = (
  structure: ElementStructureItem[],
  blocks: readonly ProseMirrorNode[],
  { from, to }: { from: number; to: number },
  added: BlockKind[]
): boolean => {
  const kinds = blocks.map(toKind);
  const before = alignStructure(kinds, structure);
  const after = alignStructure([...kinds.slice(0, from), ...added, ...kinds.slice(to)], structure);
  const countUnfit = (items: Array<number | null>) => items.filter((item) => item === null).length;

  return (
    after.items.slice(from, from + added.length).every((item) => item !== null) &&
    countUnfit(after.items) <= countUnfit(before.items) &&
    after.missing.length <= before.missing.length
  );
};
/** The block that a new element gets; not one with the name of an element around it. */
const getDefaultBlock = (
  item: ElementStructureItem,
  ancestors: string[]
): ElementStructureBlock | undefined => {
  return getChoices(item).find((choice) => {
    return !("element" in choice) || !ancestors.some((name) => sameName(name, choice.element));
  });
};
/** The element's structure, with defaults; items that would nest elements without end are optional. */
const getStructure = (
  elementViews: ElementViews,
  name: string,
  ancestors: string[]
): ElementStructureItem[] | null => {
  const structure = elementViews.describe(name, ancestors)?.structure;
  const path = [name, ...ancestors];
  const addDefaults = <T extends ElementStructureBlock>(choice: T): T => {
    if (!("element" in choice) || !choice.props) return choice;

    return { ...choice, defaults: elementViews.describe(choice.element, path)?.props };
  };

  return (
    structure?.map((item) => {
      const resolved =
        "oneOf" in item ? { ...item, oneOf: item.oneOf.map(addDefaults) } : addDefaults(item);

      return getDefaultBlock(item, path) ? resolved : { ...resolved, optional: true };
    }) ?? null
  );
};
const createElement = (schema: Schema, { name, props, blocks }: NewElement): ProseMirrorNode => {
  const attrs = createElementAttrs({
    name,
    props: (props ?? {}) as ElementData["props"],
    selfClosing: !blocks
  });

  return schema.nodes.element.create(attrs, blocks);
};
/** A new block for the item, with its own structure's blocks; `ancestors` has the parent first. */
const createStructureBlock = (
  schema: Schema,
  item: ElementStructureItem,
  elementViews: ElementViews,
  ancestors: string[],
  budget: BlockBudget
): ProseMirrorNode => {
  const block = getDefaultBlock(item, ancestors)!;

  // An empty table has no cells, and the table extension deletes it.
  if ("block" in block && block.block === "table") return createTable(schema, 3, 3, true);

  if (!("element" in block)) {
    return setFixedValues(schema.nodes[block.block].createAndFill()!, block);
  }

  const name = block.element;
  const description = elementViews.describe(name, ancestors);
  const structure = getStructure(elementViews, name, ancestors) ?? [];
  const needed = structure.filter(({ optional }) => !optional);

  budget.left -= needed.length;

  const blocks = (budget.left < 0 ? [] : needed).map((inner) => {
    return createStructureBlock(schema, inner, elementViews, [name, ...ancestors], budget);
  });
  const content = blocks.length ? blocks : [schema.nodes.paragraph.create()];

  return createElement(schema, {
    name,
    props: { ...description?.props, ...block.props },
    blocks: description?.content === false ? null : content
  });
};
/** `rest` has the blocks without room in the structure. */
const arrangeBlocks = (
  blocks: ProseMirrorNode[],
  structure: ElementStructureItem[],
  create: (item: ElementStructureItem) => ProseMirrorNode
): { arranged: ProseMirrorNode[]; rest: ProseMirrorNode[] } => {
  const { items } = alignBlocks(blocks, structure);

  blocks.forEach((block, index) => {
    if (items[index] !== null) return;

    const costs = structure.map((item, position) => {
      const hasRoom = item.repeat || !items.includes(position);

      return hasRoom ? getFitCost(item, toKind(block)) : Infinity;
    });
    const least = Math.min(...costs);

    if (least < Infinity) items[index] = costs.indexOf(least);
  });

  const rest = blocks.filter((block, index) => items[index] === null && !isEmptyParagraph(block));
  const arranged = structure.flatMap((item, position) => {
    const slot = blocks
      .filter((_, index) => items[index] === position)
      .map((block) => setFixedValues(block, item));

    return slot.length || item.optional ? slot : [create(item)];
  });

  return { arranged, rest };
};

export {
  alignBlocks,
  arrangeBlocks,
  canReplaceBlocks,
  createElement,
  createStructureBlock,
  getChoices,
  getDefaultBlock,
  getFixedAttrs,
  getSharedValues,
  getStructure,
  hasPlaceholder,
  isEmptyParagraph,
  MAX_NEW_BLOCKS,
  sameName,
  toKind
};
export type { BlockKind };
