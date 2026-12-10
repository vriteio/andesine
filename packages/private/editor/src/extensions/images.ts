import { countImages } from "#editor/lib/image-counts";
import { createBlockRangeSelection, isBlockSelection } from "./block-selection";
import { Extension } from "@tiptap/core";
import { Fragment, Slice, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, NodeSelection, TextSelection, type Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import { nanoid } from "nanoid";
import type { EditorImages } from "#editor/client-types";
import { copyWithImages } from "#editor/lib/image-clipboard";

interface ImageOptions {
  images(): EditorImages | undefined;
  notify?(type: "success" | "error", text: string): void;
}

type ImageSource = File | string;

const isAssetID = (value: string): boolean => value.startsWith("ast_");
const mapImages = (
  fragment: Fragment,
  map: (node: ProseMirrorNode) => ProseMirrorNode | null
): Fragment => {
  const nodes: ProseMirrorNode[] = [];

  fragment.forEach((node) => {
    const mapped = node.type.name === "image" ? map(node) : node.copy(mapImages(node.content, map));

    if (mapped) nodes.push(mapped);
  });

  return Fragment.fromArray(nodes);
};
/** A `data:` image becomes a file to upload; a web URL is imported; others are dropped. */
const toImageSource = async (source: string): Promise<ImageSource | null> => {
  if (/^https?:/.test(source)) return source;
  if (!source.startsWith("data:image/")) return null;

  const blob = await (await fetch(source)).blob();

  return new File([blob], "image", { type: blob.type });
};

const Images = Extension.create<ImageOptions>({
  name: "images",
  addOptions() {
    return { images: () => undefined };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;
    const options = this.options;
    const controllers = new Set<AbortController>();
    // Pasted `<img>` sources of Andesine images, for assets that can't be attached here.
    const fallbacks = new Map<string, string>();
    const startUploads = (uploads: Map<string, ImageSource>) => {
      editor.state.doc.descendants((node, pos) => {
        const source = uploads.get(node.attrs.id);
        const element =
          source &&
          (editor.view.nodeDOM(pos) as HTMLElement | null)?.querySelector("[data-image-block]");

        if (element) element.dispatchEvent(new CustomEvent("image-upload", { detail: source }));
      });
    };
    const insert = (slice: Slice, files: File[], position?: number): boolean => {
      const assetIDs = new Set<string>();
      const pasted = new Set<string>();
      const images = options.images();
      const sources = new Map(fallbacks);

      let hasImages = false;

      slice.content.descendants((node) => {
        if (node.type.name !== "image" || !node.attrs.assetID) return;

        hasImages = true;
        if (isAssetID(node.attrs.assetID)) assetIDs.add(node.attrs.assetID);
        else pasted.add(node.attrs.assetID);
      });
      if (!files.length && !hasImages) return false;
      if (!images?.enabled() || !editor.isEditable) return true;

      if (files.length) {
        const uploads = new Map<string, ImageSource>(files.map((file) => [nanoid(), file]));
        const transaction = editor.state.tr;

        const nodes = Array.from(uploads.keys(), (id) => editor.schema.nodes.image.create({ id }));

        if (position !== undefined) {
          transaction.insert(position, Fragment.fromArray(nodes));
        } else {
          transaction.replaceSelection(new Slice(Fragment.fromArray(nodes), 0, 0));
        }

        if (position === undefined) transaction.scrollIntoView();

        editor.view.dispatch(transaction);
        startUploads(uploads);
        return true;
      }

      const controller = new AbortController();

      let bookmark = (
        position === undefined
          ? editor.state.selection
          : TextSelection.near(editor.state.doc.resolve(position))
      ).getBookmark();

      const mapBookmark = ({ transaction }: { transaction: Transaction }) => {
        bookmark = bookmark.map(transaction.mapping);
      };

      controllers.add(controller);
      editor.on("transaction", mapBookmark);
      void (async () => {
        try {
          const failed = new Set<string>();

          // E.g. images copied from another workspace; the rest of the paste still goes in.
          for (const assetID of assetIDs) {
            try {
              await images.attach([assetID], controller.signal);
            } catch (error) {
              if (controller.signal.aborted) throw error;
              failed.add(assetID);
            }
          }

          const pending = new Map<string, ImageSource | null>();

          // Images without an asset here are uploaded from their pasted source.
          for (const assetID of [...failed, ...pasted]) {
            const source = isAssetID(assetID) ? sources.get(assetID) : assetID;

            pending.set(assetID, source ? await toImageSource(source).catch(() => null) : null);
          }

          if (
            controller.signal.aborted ||
            editor.isDestroyed ||
            !editor.isEditable ||
            !images.enabled()
          )
            return;

          const uploads = new Map<string, ImageSource>();
          const content = mapImages(slice.content, (node) => {
            const { assetID } = node.attrs;

            if (isAssetID(assetID) && !failed.has(assetID)) return node;

            const source = pending.get(assetID);
            const id = nanoid();

            if (!source) return null;

            uploads.set(id, source);

            return node.type.create({ ...node.attrs, id, assetID: null });
          });
          const selection = bookmark.resolve(editor.state.doc);
          const transaction = editor.state.tr.setSelection(selection);
          const previous = editor.state.doc;
          const dropped = [...pending.values()].includes(null);

          transaction.replaceSelection(new Slice(content, slice.openStart, slice.openEnd));
          // Marked as the paste or drop it is, as other plugins check, e.g. the title's length limit.
          transaction
            .setMeta("paste", position === undefined)
            .setMeta("uiEvent", position === undefined ? "paste" : "drop");
          if (position === undefined) transaction.scrollIntoView();
          editor.view.dispatch(transaction);

          // A filtered transaction, e.g. from schema constraints, pastes nothing.
          if (editor.state.doc === previous) return;

          startUploads(uploads);
          if (dropped) options.notify?.("error", "Some images could not be copied");
        } catch (error) {
          if (!controller.signal.aborted)
            options.notify?.(
              "error",
              error instanceof Error ? error.message : "Image insertion failed"
            );
        } finally {
          editor.off("transaction", mapBookmark);
          controllers.delete(controller);
        }
      })();
      return true;
    };

    const copy = (view: EditorView, event: ClipboardEvent): boolean => {
      const slice = view.state.selection.content();

      let hasImages = false;

      slice.content.descendants((node) => {
        hasImages ||= node.type.name === "image" && Boolean(node.attrs.assetID);
      });
      if (!hasImages || !options.images()?.url || !navigator.clipboard?.write) return false;

      const { dom, text } = view.serializeForClipboard(slice);

      // The copy without image URLs stays if the async clipboard fails.
      event.preventDefault();
      event.clipboardData?.setData("text/html", dom.innerHTML);
      event.clipboardData?.setData("text/plain", text);
      void copyWithImages(view, slice, options.images()).catch(() => undefined);
      if (event.type === "cut" && view.editable) {
        view.dispatch(view.state.tr.deleteSelection().scrollIntoView().setMeta("uiEvent", "cut"));
      }

      return true;
    };

    return [
      new Plugin({
        filterTransaction(transaction, state) {
          if (
            !transaction.docChanged ||
            transaction.getMeta(ySyncPluginKey) ||
            options.images()?.enabled()
          )
            return true;

          const current = countImages(state.doc);
          const next = countImages(transaction.doc);

          return [...next].every(([id, count]) => count <= (current.get(id) || 0));
        },
        appendTransaction(_transactions, _oldState, state) {
          const { selection, doc } = state;
          const node = doc.nodeAt(selection.from);

          if (
            isBlockSelection(selection) ||
            !(selection instanceof TextSelection || selection instanceof NodeSelection) ||
            node?.type.name !== "image" ||
            selection.to !== selection.from + node.nodeSize
          )
            return null;

          // Focus and native DOM selection can turn an atomic image selection into
          // a text/node selection. Keep image actions and shading on block selection.
          return state.tr.setSelection(
            createBlockRangeSelection(doc, {
              from: selection.from,
              to: selection.to,
              depth: selection.$from.depth
            })
          );
        },
        props: {
          // An `<img>` becomes an image whose asset ID is its source, until it is uploaded.
          transformPastedHTML(html) {
            const dom = new DOMParser().parseFromString(html, "text/html");
            const images = dom.querySelectorAll("img[src]");

            fallbacks.clear();
            if (!images.length || !options.images()?.enabled()) return html;

            images.forEach((image) => {
              const source = image.getAttribute("src")!;
              const figure = image.closest("figure[data-type='image']");
              const assetID = figure?.getAttribute("data-asset-id");

              if (assetID) {
                fallbacks.set(assetID, source);
                return;
              }

              const block = dom.createElement("figure");

              block.setAttribute("data-type", "image");
              block.setAttribute("data-asset-id", source);
              block.setAttribute("alt", image.getAttribute("alt") || "");
              (figure || image).replaceWith(block);
            });

            return dom.body.innerHTML;
          },
          handleDOMEvents: {
            copy,
            cut: copy
          },
          handlePaste(_view, event, slice) {
            const files = Array.from(event.clipboardData?.files || []).filter((file) =>
              file.type.startsWith("image/")
            );

            return insert(slice, files);
          },
          handleDrop(view, event, slice, moved) {
            if (moved) return false;

            const files = Array.from(event.dataTransfer?.files || []).filter((file) =>
              file.type.startsWith("image/")
            );
            const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;

            if (files.length && position === undefined) return true;

            return insert(slice, files, position);
          }
        },
        view() {
          return {
            destroy() {
              for (const controller of controllers) controller.abort();
            }
          };
        }
      })
    ];
  }
});

export { Images };
