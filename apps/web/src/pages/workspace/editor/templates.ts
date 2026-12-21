import type { ContentNode } from "@andesine/document";
import type { EditorTemplates } from "@andesine/editor";
import { useWorkspace } from "#web/context/workspace";
import { captureEvent } from "#web/lib/analytics";
import { client } from "#web/lib/api";

const getImageAssetIDs = (node: ContentNode): string[] => {
  const assetID = node.type === "image" ? node.attrs?.assetID : undefined;
  const children = (node.content ?? []).flatMap(getImageAssetIDs);

  return typeof assetID === "string" ? [assetID, ...children] : children;
};

/** Entries in .Templates for the editor's / menu, and "Save as template" into it. */
const useEditorTemplates = (entryID: () => string | undefined): EditorTemplates => {
  const { content } = useWorkspace();

  return {
    list: () => content.entries.getTemplates().filter(({ id }) => id !== entryID()),
    load: async (id) => {
      const { content: document } = await client.entries.get({ id });
      const targetID = entryID();

      // The open entry needs access to the template's images before they're in its content.
      if (targetID) {
        await Promise.all(
          [...new Set(getImageAssetIDs(document))].map((assetID) => {
            return client.assets.attach({ assetID, entryID: targetID });
          })
        );
      }

      captureEvent("template_used", { surface: "slash_menu", source: "session" });

      return document;
    },
    save: async (name, blocks) => {
      const collectionID = content.collections.getBuiltInID({ name: ".Templates" });

      if (!collectionID) throw new Error("Templates aren't available in this workspace");

      await client.entries.create({
        collectionID,
        document: {
          type: "doc",
          content: [{ type: "title", content: [{ type: "text", text: name }] }, ...blocks]
        } as ContentNode
      });
    }
  };
};

export { useEditorTemplates };
