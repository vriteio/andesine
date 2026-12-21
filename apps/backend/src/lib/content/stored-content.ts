import { serializeContentDocument } from "@andesine/server/content";
import { normalizeContentElements, type ContentNode } from "@andesine/document";
import { applyUpdate, Doc } from "yjs";

/** Normalized as live snapshots are, so the hash matches the one that writes compare against. */
const readStoredContent = (
  state: Uint8Array | null,
  storedDocument: ContentNode | null
): ContentNode => {
  const document = new Doc();

  if (state) applyUpdate(document, new Uint8Array(state));

  const content = normalizeContentElements(storedDocument || serializeContentDocument(document));

  document.destroy();

  return content;
};

export { readStoredContent };
