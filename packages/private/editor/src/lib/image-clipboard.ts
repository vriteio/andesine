import type { Editor } from "@tiptap/core";
import type { Slice } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";
import type { EditorImages } from "#editor/client-types";

const getEditorImages = (editor: Editor): EditorImages | undefined => {
  const extension = editor.extensionManager.extensions.find(({ name }) => name === "images");

  return extension?.options.images();
};
/**
 * Writes the slice with each image's temporary URL in an `<img>`, so it pastes into other
 * workspaces and apps for an hour. Without the async clipboard, the copy keeps only the asset IDs.
 */
const copyWithImages = async (
  view: EditorView,
  slice: Slice,
  images: EditorImages | undefined
): Promise<void> => {
  const { dom, text } = view.serializeForClipboard(slice);
  const figures = dom.querySelectorAll<HTMLElement>("figure[data-type='image'][data-asset-id]");
  const html = Promise.all(
    Array.from(figures, async (figure) => {
      const url = await images
        ?.url?.(figure.dataset.assetId!, AbortSignal.timeout(30_000))
        .catch(() => null);

      if (!url) return;

      const image = document.createElement("img");

      image.src = url;
      image.alt = figure.getAttribute("alt") || "";
      figure.append(image);
    })
  ).then(() => new Blob([dom.innerHTML], { type: "text/html" }));

  await navigator.clipboard.write([
    new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": html })
  ]);
};

export { copyWithImages, getEditorImages };
