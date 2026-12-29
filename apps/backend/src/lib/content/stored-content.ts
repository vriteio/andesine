import { serializeContentDocument } from "@andesine/server/content";
import { normalizeContentElements, type ContentNode } from "@andesine/document";
import { applyUpdate, Doc } from "yjs";

/** Read from the state as live snapshots are, so the hash matches the one that writes compare. */
const readStoredContent = (
  state: Uint8Array | null,
  storedDocument: ContentNode | null
): ContentNode => {
  const document = new Doc();

  if (state) applyUpdate(document, new Uint8Array(state));

  const content = normalizeContentElements(
    state || !storedDocument ? serializeContentDocument(document) : storedDocument
  );

  document.destroy();

  return content;
};

export { readStoredContent };
