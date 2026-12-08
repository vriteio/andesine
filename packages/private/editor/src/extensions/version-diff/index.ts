import { Decoration, type Editor, Extension } from "@tiptap/core";
import clsx from "clsx";
import { type Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorDiff, type EditorDiffChange } from "../../client-types";
import { createWidgetRenderer } from "../../lib";
import { splitAttributeChanges } from "../../lib/suggestion-diff";
import { getChipAttributes } from "../../lib/suggestion-render";
import { VersionDiffBadges } from "./badges";

interface VersionDiffOptions extends EditorDiff {
  owner: unknown;
}

interface ChangeBadgeGroup {
  alignToBlock: boolean;
  block: boolean;
  nestedBlock: boolean;
  side: number;
  types: Set<EditorDiffChange["type"]>;
}

const getChangeClass = (change: EditorDiffChange) => {
  const removedInlineClass =
    change.type === "removed" && change.inline ? " version-diff-removed-inline" : "";

  return `version-diff-${change.type} version-diff-${
    change.inline ? "inline" : "block"
  }${removedInlineClass}`;
};
const getChangeAnchor = (document: ProseMirrorNode, change: EditorDiffChange) => {
  if (!change.inline) {
    const node = document.nodeAt(change.from);

    if (node?.type.name === "codeBlock") {
      return {
        block: true,
        nestedBlock: false,
        position: change.from,
        side: -1,
        alignToBlock: true
      };
    }

    return {
      block: true,
      nestedBlock: Boolean(node && !node.isLeaf),
      position: node && !node.isLeaf ? change.from + 1 : change.from,
      side: node?.type.name === "property" ? 1 : -1
    };
  }

  const position = document.resolve(change.from);

  for (let depth = position.depth; depth > 0; depth -= 1) {
    if (position.node(depth).type.name === "codeBlock") {
      return {
        block: true,
        nestedBlock: false,
        position: position.before(depth),
        side: -1,
        alignToBlock: true
      };
    }
    if (position.node(depth).isBlock) {
      return { block: true, nestedBlock: true, position: position.start(depth), side: -1 };
    }
  }

  return { block: false, nestedBlock: false, position: change.from, side: -1 };
};
const getChangeAttributes = (document: ProseMirrorNode, change: EditorDiffChange) => {
  const type = change.inline ? "" : (document.nodeAt(change.from)?.type.name ?? "");
  const { chip, isRestyled } = splitAttributeChanges(type, change.attributes ?? []);
  // As suggestions show them, e.g. a custom view without its tag.
  const chipAttributes = chip.length ? getChipAttributes(chip) : undefined;
  // Blocks shade for restyling attributes only; a chip shows the others.
  const isShaded = !change.attributes || isRestyled;

  return {
    ...chipAttributes,
    ...(chipAttributes && {
      "aria-description": `Changed: ${chipAttributes["data-suggestion-attributes"]}`
    }),
    class: clsx(
      isShaded && getChangeClass(change),
      chipAttributes && "suggestion-attributes version-diff-attributes"
    )
  };
};
const getTablePosition = (document: ProseMirrorNode, position: number) => {
  const resolved = document.resolve(position);

  for (let depth = resolved.depth; depth > 0; depth -= 1) {
    if (resolved.node(depth).type.name === "table") return resolved.before(depth);
  }

  return null;
};
const getBadgeAnchorClass = (group: ChangeBadgeGroup) => {
  return [
    "version-diff-badges-anchor",
    group.block && "version-diff-badges-anchor-block",
    group.nestedBlock && "version-diff-badges-anchor-nested"
  ]
    .filter(Boolean)
    .join(" ");
};
const createVersionDiffDecorations = (
  editor: Editor,
  document: ProseMirrorNode,
  changes: EditorDiffChange[],
  owner: unknown
): Decoration[] => {
  const badgeGroups = new Map<number, ChangeBadgeGroup>();
  const changedTables = new Set<number>();
  const decorations: Decoration[] = changes.map((change) => {
    if (!change.inline && document.nodeAt(change.from)?.type.name === "table") {
      if (!change.attributes) {
        return Decoration.Node(change.from, change.to, {}, { tableDiff: change.type });
      }

      // A resized table shows its chip and badge; its cells mark their own changes.
      changedTables.add(change.from);

      return Decoration.Node(change.from, change.to, getChangeAttributes(document, change));
    }

    if (!change.inline && document.nodeAt(change.from)?.type.name === "element") {
      return Decoration.Node(
        change.from,
        change.to,
        { "data-element-diff": change.type, ...getChangeAttributes(document, change) },
        { elementDiff: change.type }
      );
    }

    const attributes = getChangeAttributes(document, change);
    const tablePosition = getTablePosition(document, change.from);

    // The table's badge stands for its cells, as theirs would be in its scroll area.
    if (tablePosition !== null) {
      changedTables.add(tablePosition);

      return change.inline
        ? Decoration.Inline(change.from, change.to, attributes)
        : Decoration.Node(change.from, change.to, attributes);
    }

    const anchor = getChangeAnchor(document, change);
    const group = badgeGroups.get(anchor.position) ?? {
      alignToBlock:
        anchor.alignToBlock ||
        (!change.inline && document.nodeAt(change.from)?.type.name === "image"),
      block: anchor.block,
      nestedBlock: anchor.nestedBlock,
      side: anchor.side,
      types: new Set<EditorDiffChange["type"]>()
    };

    group.types.add(change.inline ? "modified" : change.type);
    badgeGroups.set(anchor.position, group);

    return change.inline
      ? Decoration.Inline(change.from, change.to, attributes)
      : Decoration.Node(change.from, change.to, attributes);
  });

  for (const position of changedTables) {
    const table = document.nodeAt(position)!;

    decorations.push(
      Decoration.Node(
        position,
        position + table.nodeSize,
        {},
        {
          tableDiff: "modified",
          tableDiffNested: true
        }
      )
    );
  }

  for (const [position, group] of badgeGroups) {
    const types = [...group.types];

    decorations.push(
      createWidgetRenderer(VersionDiffBadges, {
        class: getBadgeAnchorClass(group),
        editor,
        key: `version-diff-badges:${position}:${types.join(",")}`,
        owner,
        pos: position,
        props: { types, alignToBlock: group.alignToBlock },
        side: group.side
      })
    );
  }

  return decorations;
};

const VersionDiff = Extension.create<VersionDiffOptions>({
  name: "versionDiff",
  addOptions() {
    return { changes: [], owner: null };
  },
  addDecorations() {
    const changes = this.options.changes;
    const owner = this.options.owner;

    return {
      create: ({ editor, state }) => {
        return createVersionDiffDecorations(editor, state.doc, changes, owner);
      },
      update: "manual"
    };
  }
});

export { VersionDiff };
export { createVersionComparison } from "./merge";
