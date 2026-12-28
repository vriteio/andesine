import { useNotify } from "#web/context/notifications";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import { normalizeCollectionName } from "#web/lib/validation/content-name";
import { type Command, onlyIf } from "./command";
import { useOpenPage } from "./use-open-page";

const NEW_COLLECTION_ID = "coll_new";

const useCreateCommands = () => {
  const notify = useNotify();
  const openPage = useOpenPage();
  const { openEntryID } = usePalette();
  const { content } = useWorkspace();
  const getCollectionID = () => {
    return content.entries.get({ entryID: openEntryID() ?? "" })?.collectionID ?? null;
  };
  const createEntry = (targetID: string | null, templateID?: string) => {
    const created = content.entries.create({ collectionID: targetID ?? undefined, templateID });

    if (created) openPage(created.id);
  };
  const createCollection = (parentID: string | null, name: string) => {
    const error = content.validateName({
      id: NEW_COLLECTION_ID,
      parentID,
      kind: "collection",
      name
    });

    if (error) {
      notify({ type: "error", text: error });

      return;
    }

    const created = content.collections.create({ parentID: parentID ?? undefined });

    if (!created) return;

    content.collections.update({
      collectionID: created.id,
      updates: { name: normalizeCollectionName(name) }
    });
  };

  return (): Command[] => {
    const targets = [getCollectionID(), null];
    const targetID = targets.find((id) => {
      return content.canEntry(id, "entry:create") && !content.hasActiveSchemaMigration(id);
    });
    const parentID = targets.find((id) => content.canCollection(id, "collection:create-child"));

    if (content.syncing()) return [];

    return [
      ...onlyIf(targetID !== undefined, {
        id: "new_entry",
        label: "New entry",
        icon: "i-lucide:file-plus-2",
        shortcut: "$mod+e",
        run: () => createEntry(targetID!)
      }),
      ...onlyIf(targetID !== undefined && content.entries.getTemplates().length, {
        id: "new_from_template",
        label: "New from template",
        icon: "i-lucide:layout-grid-plus",
        input: {
          placeholder: "Choose a template",
          options: () => {
            return content.entries
              .getTemplates()
              .map(({ id, name }) => ({ id, label: name, icon: "i-lucide:file-text" }));
          }
        },
        run: (input) => createEntry(targetID!, input)
      }),
      ...onlyIf(parentID !== undefined, {
        id: "new_collection",
        label: "New collection",
        icon: "i-material-symbols:create-new-folder-outline-rounded",
        shortcut: "$mod+shift+c",
        input: { placeholder: "Name of the collection" },
        run: (input) => createCollection(parentID!, input)
      })
    ];
  };
};

export { useCreateCommands };
