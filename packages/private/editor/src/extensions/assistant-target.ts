import { type Editor, Extension } from "@tiptap/core";
import { type EditorState, Plugin, PluginKey, Selection } from "@tiptap/pm/state";
import { DecorationSet, type EditorView } from "@tiptap/pm/view";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import type { EditorAssistant } from "#editor/client-types";
import { isBlockSelection } from "./block-selection";
import { type CommentDraft, createHighlight, getBlocks, getTextCommentTarget } from "./comments";

interface AssistantTargetState {
  targets: CommentDraft[];
  decorations: DecorationSet;
}
interface SelectedBlock {
  id: string;
  listedID: string;
}

const assistantTargetKey = new PluginKey<AssistantTargetState>("assistantTarget");

const getSelectedBlocks = ({ doc, selection }: EditorState): SelectedBlock[] => {
  const { from, to } = selection;
  const blocks: SelectedBlock[] = [];

  doc.nodesBetween(from, to, (node, pos) => {
    const { id } = node.attrs;
    const isSelected = pos >= from;

    if (typeof id !== "string" || (!isSelected && !node.isTextblock)) return true;

    const $pos = doc.resolve(pos);
    const depth = $pos.depth && $pos.node(1).type.name === "fragment" ? 2 : 1;
    const listed = $pos.depth >= depth ? $pos.node(depth) : node;

    blocks.push({ id, listedID: String(listed.attrs.id ?? id) });

    return false;
  });

  return blocks;
};
const createDecorations = (state: EditorState, targets: CommentDraft[]): DecorationSet => {
  const getBlock = (blockID: string) => getBlocks(state.doc).get(blockID) ?? null;
  const highlights = targets.map((target) => {
    const draft = "blockID" in target ? target : { blockID: null, ...target };

    return createHighlight(state, draft, null, false, getBlock);
  });

  return DecorationSet.create(
    state.doc,
    highlights.filter((highlight) => highlight !== null)
  );
};
const askAssistant = (editor: Editor, assistant: EditorAssistant | undefined): void => {
  if (!assistant) return;

  assistant.close();

  const { state, view } = editor;
  const { doc, selection } = state;
  const isText = !selection.empty && !isBlockSelection(selection);
  const text = isText ? getTextCommentTarget(editor)?.draft : null;
  const blocks = getSelectedBlocks(state);
  const targets = text ? [text] : blocks.map(({ id }) => ({ blockID: id }));

  view.dispatch(
    state.tr
      // The highlight replaces the selection, whose menu would cover the prompt.
      .setSelection(Selection.near(doc.resolve(selection.to), -1))
      .setMeta(assistantTargetKey, targets)
  );
  assistant.open({
    selection: doc.textBetween(selection.from, selection.to, "\n") || undefined,
    blockIDs: [...new Set(blocks.map(({ listedID }) => listedID))]
  });
};
const clearAssistantTarget = ({ state, view }: Editor): void => {
  view.dispatch(state.tr.setMeta(assistantTargetKey, []));
};
const hasAssistantTarget = (state: EditorState): boolean => {
  return Boolean(assistantTargetKey.getState(state)?.targets.length);
};
const getAssistantTargetElement = (view: EditorView): HTMLElement | null => {
  const highlights = assistantTargetKey.getState(view.state)?.decorations.find() ?? [];
  const last = highlights.sort((a, b) => a.to - b.to).at(-1);

  if (!last) return null;

  const $end = view.state.doc.resolve(last.to);
  const isText = last.spec.comment === undefined && $end.depth > 0;
  const dom = view.nodeDOM(isText ? $end.before() : last.from);

  return dom instanceof HTMLElement ? dom : null;
};

const AssistantTarget = Extension.create({
  name: "assistantTarget",
  addProseMirrorPlugins() {
    return [
      new Plugin<AssistantTargetState>({
        key: assistantTargetKey,
        state: {
          init: () => ({ targets: [], decorations: DecorationSet.empty }),
          apply: (tr, value, _, state) => {
            const meta = tr.getMeta(assistantTargetKey) as CommentDraft[] | undefined;
            const targets = meta ?? value.targets;
            // Remote changes replace the whole document, so mapping would drop the highlights.
            const isRemoteChange = Boolean(tr.getMeta(ySyncPluginKey)?.isChangeOrigin);

            if (meta || (targets.length && isRemoteChange)) {
              return { targets, decorations: createDecorations(state, targets) };
            }

            return { targets, decorations: value.decorations.map(tr.mapping, tr.doc) };
          }
        },
        props: {
          decorations: (state) => assistantTargetKey.getState(state)?.decorations
        }
      })
    ];
  }
});

export {
  askAssistant,
  AssistantTarget,
  clearAssistantTarget,
  getAssistantTargetElement,
  hasAssistantTarget
};
