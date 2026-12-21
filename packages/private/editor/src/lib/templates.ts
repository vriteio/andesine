import type { Editor, JSONContent } from "@tiptap/core";
import { createBlockActionTarget } from "./block-action-target";

/** A template's body: its blocks without the title and properties, with fragments unwrapped. */
const getTemplateBlocks = (document: JSONContent): JSONContent[] => {
  return (document.content ?? []).flatMap((node) => {
    if (node.type === "title" || node.type === "property") return [];

    return node.type === "fragment" ? (node.content ?? []) : [node];
  });
};
const tryInsert = (editor: Editor, depth: number, blocks: JSONContent[], replace: boolean) => {
  const { $from } = editor.state.selection;
  const target = createBlockActionTarget(editor, [
    { node: $from.node(depth), pos: $from.before(depth) }
  ]);

  try {
    return replace
      ? target.replace(blocks.length ? blocks : [{ type: "paragraph" }])
      : target.insertAfter(blocks);
  } catch {
    return false;
  } finally {
    target.release();
  }
};
/**
 * Puts the blocks in place of the cursor's empty paragraph, or after it; inside a list or a
 * quote, where they may not fit, after the closest block that takes them. False if none does.
 */
const insertTemplateBlocks = (editor: Editor, blocks: JSONContent[]): boolean => {
  const { $from } = editor.state.selection;

  if (tryInsert(editor, $from.depth, blocks, !$from.parent.content.size)) return true;

  for (let depth = $from.depth - 1; depth > 0; depth--) {
    if (tryInsert(editor, depth, blocks, false)) return true;
  }

  return false;
};

export { getTemplateBlocks, insertTemplateBlocks };
