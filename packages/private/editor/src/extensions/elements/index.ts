import {
  canonicalElementValue,
  getElementData,
  normalizeElementAttributes
} from "@andesine/document";
import { Extension, type EditorEvents } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { dropPoint } from "@tiptap/pm/transform";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import { createElementPresentationPlugin } from "../element-presentation";
import { createDropTargetPlugin, dropTargetPluginKey, EMPTY_DROP_TARGET } from "../drop-target";
import { canDrop, getInvalidElementInsertion, unwrapOpenElements } from "./insertion";
import { createViewGapPlugin, findGapAtClick, handleElementKeys, showsView } from "./navigation";
import { createStructurePlugin } from "./structure";
import { getDropSlot } from "#editor/ui/element-view-drop";
import type { ElementViews } from "#editor/client-types";
import {
  acceptsBlock,
  addsRejectedChildren,
  getAccepts,
  getElementAncestors
} from "#editor/lib/element-content";

interface ElementsOptions {
  notify?(type: "success" | "error", text: string): void;
  /** Their content rules limit what elements' content takes. */
  elementViews?: ElementViews;
}

const Elements = Extension.create<ElementsOptions>({
  name: "elements",
  priority: 110,
  addOptions() {
    return {};
  },
  addProseMirrorPlugins() {
    const { editor, options } = this;

    return [
      createElementPresentationPlugin(),
      createDropTargetPlugin(),
      createViewGapPlugin(editor),
      ...(options.elementViews
        ? [
            createStructurePlugin({
              notify: options.notify,
              elementViews: options.elementViews
            })
          ]
        : []),
      new Plugin({
        props: {
          handleKeyDown: (view, event) => handleElementKeys(editor, view, event),
          handleClick(view, _pos, event) {
            const gap = view.editable ? findGapAtClick(view, event) : null;

            if (gap) view.dispatch(view.state.tr.setSelection(gap));

            return Boolean(gap);
          },
          transformCopied: unwrapOpenElements,
          transformPasted: unwrapOpenElements,
          handlePaste(view, _event, slice) {
            const invalid = getInvalidElementInsertion(view.state.selection.$from, slice);

            if (!invalid) {
              return false;
            }
            options.notify?.(
              "error",
              `Cannot paste: this location does not allow ${invalid} blocks.`
            );
            return true;
          },
          handleDrop(view, event, slice) {
            const position = view.posAtCoords({ left: event.clientX, top: event.clientY });
            const target =
              position && (dropPoint(view.state.doc, position.pos, slice) ?? position.pos);
            const invalid =
              target !== null && getInvalidElementInsertion(view.state.doc.resolve(target), slice);

            if (!invalid) {
              return false;
            }
            options.notify?.(
              "error",
              `Cannot move: this location does not allow ${invalid} blocks.`
            );
            return true;
          }
        },
        filterTransaction(transaction) {
          const { elementViews } = options;

          if (!transaction.docChanged || transaction.getMeta(ySyncPluginKey)) {
            return true;
          }
          // A drop into a self-closing element opens it; `appendTransaction` updates its attrs.
          const opensSelfClosing = transaction.getMeta("uiEvent") === "drop";
          let valid = true;

          transaction.doc.descendants((node, pos) => {
            if (node.type.name !== "element") {
              return;
            }
            try {
              const data = getElementData(node.attrs);
              const isOpened = data.selfClosing && node.childCount && !opensSelfClosing;
              // A view shows a self-closing element's content too, so any content opens it.
              const ancestors = isOpened ? getElementAncestors(transaction.doc, pos) : [];

              if (isOpened && !elementViews?.resolve(data.name, ancestors)) {
                valid = false;
              }
            } catch {
              valid = false;
            }
          });

          if (!valid || !elementViews || transaction.getMeta("elementCleanUp")) return valid;

          // Elements with content rules take only blocks they accept; content already there stays.
          const addsRejected = addsRejectedChildren(transaction, elementViews, true);
          const action = { paste: "paste", drop: "move" }[transaction.getMeta("uiEvent") as string];

          if (addsRejected && action) {
            options.notify?.(
              "error",
              `Cannot ${action}: the element here doesn't accept these blocks.`
            );
          }

          return !addsRejected;
        },
        appendTransaction(transactions, _oldState, state) {
          if (!transactions.some((transaction) => transaction.docChanged)) {
            return null;
          }
          const { elementViews } = options;
          const tr = state.tr;
          const isDrop = transactions.some(
            (transaction) => transaction.getMeta("uiEvent") === "drop"
          );
          const placeholders: number[] = [];

          state.doc.descendants((node, position) => {
            if (node.type.name !== "element") {
              return;
            }
            // A drop into an element that takes no paragraphs replaces its empty placeholder one.
            const rules =
              isDrop && elementViews && node.childCount > 1
                ? getAccepts(state.doc, position, elementViews)
                : null;

            node.forEach((child, offset) => {
              const isPlaceholder = rules && child.type.name === "paragraph" && !child.content.size;

              if (isPlaceholder && !acceptsBlock(rules, child)) {
                placeholders.push(position + 1 + offset);
              }
            });
            try {
              const attrs = normalizeElementAttributes(
                node.attrs.selfClosing && node.childCount
                  ? { ...node.attrs, selfClosing: false }
                  : node.attrs
              );
              if (canonicalElementValue(attrs) !== canonicalElementValue(node.attrs)) {
                tr.setNodeMarkup(position, undefined, attrs);
              }
            } catch {
              /* Server validation rejects invalid remote attributes. */
            }
          });
          placeholders.reverse().forEach((position) => tr.delete(position, position + 2));
          return tr.docChanged ? tr : null;
        },
        view(view) {
          // Over a place that doesn't take the dragged blocks, no drop cursor and no drop.
          // Among droppable areas, the views mark the target, e.g. the card whose place it takes.
          const onDragOver = (event: DragEvent) => {
            const coords = { left: event.clientX, top: event.clientY };
            const slot = view.dragging ? getDropSlot(editor, coords) : undefined;
            const allowed =
              !view.dragging || (slot !== null && canDrop(view, coords, options.elementViews));
            const effect = view.dragging?.move ? "move" : "copy";
            const target = slot && allowed ? slot.target : null;

            if (event.dataTransfer && view.dragging) {
              event.dataTransfer.dropEffect = allowed ? effect : "none";
            }

            if (dropTargetPluginKey.getState(view.state)?.target !== target) {
              view.dispatch(view.state.tr.setMeta(dropTargetPluginKey, { target }));
            }

            // After the drop cursor plugin, which can create the cursor in this event.
            requestAnimationFrame(() => {
              const cursor =
                view.dom.offsetParent?.querySelector<HTMLElement>(":scope > .drop-cursor");

              if (cursor) cursor.style.visibility = allowed && slot === undefined ? "" : "hidden";
            });
          };
          const onDragEnd = (event: DragEvent) => {
            const current = dropTargetPluginKey.getState(view.state);

            // The editor clears its drag only for drags from its content; a drag from the drag
            // handle or a view's UI that isn't dropped would keep it, and with it drop positions.
            if (event.type === "dragend") view.dragging = null;

            if (!current?.dragged && current?.target === null) return;

            view.dispatch(view.state.tr.setMeta(dropTargetPluginKey, EMPTY_DROP_TARGET));
          };
          const activate = ({ transaction }: EditorEvents["transaction"]) => {
            const target = transaction.getMeta("elementEdit");

            if (!target) {
              return;
            }
            queueMicrotask(() => {
              if (editor.isDestroyed || editor.state.selection.from !== target.position) return;

              const dom = editor.view.nodeDOM(target.position);

              if (dom instanceof HTMLElement) {
                dom.dispatchEvent(new CustomEvent("element-edit", { detail: target }));
              }
            });
          };

          editor.on("transaction", activate);
          view.dom.addEventListener("dragover", onDragOver);
          document.addEventListener("drop", onDragEnd);
          document.addEventListener("dragend", onDragEnd);
          return {
            destroy() {
              editor.off("transaction", activate);
              view.dom.removeEventListener("dragover", onDragOver);
              document.removeEventListener("drop", onDragEnd);
              document.removeEventListener("dragend", onDragEnd);
            }
          };
        }
      })
    ];
  }
});

export { showsView, Elements };
