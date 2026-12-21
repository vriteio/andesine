import { type MenuItem } from "@andesine/components";
import { createEffect, createMemo, createSignal, on } from "solid-js";
import { useTree } from "@andesine/components/tree";
import { useExtensionPageItems } from "#web/components/extensions/page-menu-items";
import { useClipboard } from "#web/context/clipboard";
import { usePublishing } from "#web/context/publishing";
import { useWorkspace } from "#web/context/workspace";
import { useNotify } from "#web/context/notifications";
import { usePublishingActions } from "./publishing-actions";

const useEntryMenu = (entryID: string) => {
  const { copyText } = useClipboard();
  const { content } = useWorkspace();
  const notify = useNotify();
  const publishing = usePublishing();
  const publishingActions = usePublishingActions();
  const extensionPageItems = useExtensionPageItems("entry");
  const [{ selection }, { setRenaming, setSelection }] = useTree();
  const [menuOpened, setMenuOpened] = createSignal(false);
  const startRenaming = () => {
    setMenuOpened(false);
    queueMicrotask(() => setRenaming(entryID));
  };
  // Built only while the menu is open; every row's queries would otherwise run on each change.
  const dropdownOptions = createMemo(() => {
    if (!menuOpened()) return [];

    const options: Array<MenuItem[]> = [];
    const selectedCount = selection().length;
    const isMulti = selectedCount > 1;
    const entry = content.entries.get({ entryID });
    const selectedEntries = selection().flatMap((id) => {
      const selectedEntry = content.entries.get({ entryID: id });

      return selectedEntry ? [selectedEntry] : [];
    });
    const targetEntries = isMulti ? selectedEntries : entry ? [entry] : [];
    const entriesOnly = targetEntries.length === selectedCount;
    const publishingEnabled = targetEntries.every((selectedEntry) => {
      const status = content.getEntryPublishingStatus(selectedEntry.id);

      return status === "published" || status === "unpublished";
    });
    const publishingTarget = {
      ids: targetEntries.map((selectedEntry) => selectedEntry.id),
      type: "entry" as const
    };
    const canEdit = targetEntries.every((selectedEntry) => {
      return content.canEntry(selectedEntry.collectionID || null, "entry:update");
    });
    const selectedIDs = isMulti ? selection() : [entryID];
    const selected = content.tree.splitIDs({ ids: selectedIDs });
    const containsOnlyWorkingContent =
      selected.collections.length + selected.entries.length === selectedIDs.length;
    const canDelete =
      containsOnlyWorkingContent &&
      selected.collections.every((id) => {
        return content.canCollection(id, "collection:delete");
      }) &&
      selected.entries.every((id) => {
        const targetEntry = content.entries.get({ entryID: id });

        return content.canEntry(targetEntry?.collectionID || null, "entry:delete");
      });
    const canManagePublishing =
      content.publishing() !== null && !content.offline() && !content.syncing();
    const canPublish = targetEntries.every((selectedEntry) => {
      return content.canEntry(selectedEntry.collectionID || null, "publishing:publish");
    });
    const canUnpublish = targetEntries.every((selectedEntry) => {
      return (
        Boolean(publishing.getPublishedEntryRoot(selectedEntry.id)) &&
        content.canEntry(selectedEntry.collectionID || null, "publishing:unpublish")
      );
    });
    const migrationBlocked =
      selected.collections.some((id) => content.hasActiveSchemaMigration(id, true)) ||
      selected.entries.some((id) => {
        const selectedEntry = content.entries.get({ entryID: id });

        return content.hasActiveSchemaMigration(selectedEntry?.collectionID || null);
      });
    const migrationDisabled = migrationBlocked ? "Schema migration in progress" : false;

    if (content.offline() && isMulti) return [];

    if (!isMulti) {
      const entryOptions: MenuItem[] = [
        {
          label: "Copy ID",
          icon: "i-lucide:copy",
          shortcut: "$mod+alt+c",
          onClick: () => {
            void copyText(entryID, {
              success: "ID copied to clipboard",
              fallback: { title: "Copy ID manually" }
            });
          }
        }
      ];

      if (canEdit && !content.offline()) {
        entryOptions.push({
          label: "Rename entry",
          icon: "i-lucide:pencil",
          disabled: migrationDisabled,
          shortcut: "f2",
          onClick: () => {
            if (canEdit && !content.readOnly(entry?.collectionID || null)) startRenaming();
          }
        });
      }

      const templatesID = content.collections.getBuiltInID({ name: ".Templates" });
      const canSaveAsTemplate =
        entry &&
        templatesID &&
        !content.collections.getBuiltInName({ collectionID: entry.collectionID ?? null }) &&
        content.canEntry(templatesID, "entry:create");

      if (canSaveAsTemplate && !content.offline()) {
        entryOptions.push({
          label: "Save as template",
          icon: "i-lucide:layout-template",
          onClick: () => {
            const template = content.entries.create({
              collectionID: templatesID,
              templateID: entryID
            });

            // Templates are hidden by default, so the copy shows nowhere else.
            if (template) {
              notify({ type: "success", text: `Saved to templates as ${template.name}` });
            }
          }
        });
      }

      options.push(entryOptions);

      if (content.offline()) return options;
    }

    if (entriesOnly && canManagePublishing) {
      const publishingOptions: MenuItem[] = [];

      if (
        publishingEnabled &&
        canPublish &&
        publishingActions.hasPendingChanges(publishingTarget)
      ) {
        publishingOptions.push({
          label: isMulti ? `Publish current for ${selectedCount} entries` : "Publish current",
          icon: "i-material-symbols:publish-rounded",
          onClick: () => publishingActions.open("publish", publishingTarget)
        });
      }

      if (publishingActions.canRevert(publishingTarget)) {
        publishingOptions.push({
          label: isMulti
            ? `Revert pending changes for ${selectedCount} entries`
            : "Revert pending changes",
          icon: "i-lucide:undo-2",
          disabled: publishingActions.revertPending(),
          onClick: () => publishingActions.openRevert(publishingTarget)
        });
      }

      if (canUnpublish) {
        publishingOptions.push({
          label: isMulti ? `Unpublish ${selectedCount} entries` : "Unpublish",
          icon: "i-material-symbols:unpublished-outline-rounded",
          onClick: () => publishingActions.open("unpublish", publishingTarget)
        });
      }

      if (publishingOptions.length > 0) options.push(publishingOptions);
    }

    if (!isMulti) {
      const pageItems = extensionPageItems.getItems(entryID);

      if (pageItems.length) options.push(pageItems);
    }

    if (canDelete) {
      options.push([
        {
          label: isMulti ? `Delete ${selectedCount} items` : "Delete",
          icon: "i-lucide:trash",
          color: "danger",
          disabled: migrationDisabled,
          shortcut: "$mod+backspace",
          onClick: () => {
            if (!canDelete || content.offline() || content.syncing()) return;
            content.tree.delete({ ids: isMulti ? selection() : [entryID] });
            setSelection([]);
          }
        }
      ]);
    }
    return options;
  });

  createEffect(
    on(menuOpened, (opened) => {
      if (!opened || selection().includes(entryID)) return;

      setSelection([entryID]);
    })
  );

  return { dropdownOptions, menuOpened, setMenuOpened };
};

export { useEntryMenu };
