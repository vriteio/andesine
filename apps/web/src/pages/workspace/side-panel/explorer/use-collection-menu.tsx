import { useDropdown, type MenuItem } from "@andesine/components";
import { useNavigate, useParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, type JSX, on } from "solid-js";
import { useClipboard } from "#web/context/clipboard";
import { useNotify } from "#web/context/notifications";
import { usePublishing } from "#web/context/publishing";
import { useWorkspace } from "#web/context/workspace";
import { useCanManageGuests } from "#web/lib/policy/guests";
import { useTree } from "@andesine/components/tree";
import { useExtensionPageItems } from "#web/components/extensions/page-menu-items";
import { usePublishingActions } from "./publishing-actions";
import { useSchemaActions } from "./schema-actions";
import { ExplorerSchemaMigrationMenu } from "./explorer-schema-migration";
import { markCreated } from "./created-items";

const useCollectionMenu = (collectionID: string) => {
  const { copyText } = useClipboard();
  const notify = useNotify();
  const { closeMobileDropdowns } = useDropdown();
  const { content, currentWorkspace } = useWorkspace();
  const canManageGuests = useCanManageGuests();
  const publishing = usePublishing();
  const navigate = useNavigate();
  const params = useParams<{ workspaceID?: string }>();
  const publishingActions = usePublishingActions();
  const schemaActions = useSchemaActions();
  const extensionPageItems = useExtensionPageItems("collection");
  const [{ selection }, { setExpanded, setRenaming, setSelection }] = useTree();
  const [menuOpened, setMenuOpened] = createSignal(false);
  const [createMenuOpened, setCreateMenuOpened] = createSignal(false);
  const startRenaming = (id: string) => {
    setMenuOpened(false);
    setCreateMenuOpened(false);
    queueMicrotask(() => setRenaming(id));
  };
  const inTrash = () => content.collections.getBuiltInName({ collectionID }) === ".Trash";
  const getCreateOptions = (): MenuItem[] => {
    const collection = content.collections.get({ collectionID });
    const canCreateCollection = Boolean(
      collection && !inTrash() && content.canCollection(collection.id, "collection:create-child")
    );
    const canCreateEntry = Boolean(
      collection && !inTrash() && content.canEntry(collection.id, "entry:create")
    );
    const templates = canCreateEntry ? content.entries.getTemplates() : [];
    const migrating = content.hasActiveSchemaMigration(collectionID);
    const createOptions: MenuItem[] = [];
    const createEntry = (templateID?: string) => {
      if (!collection || content.readOnly(collection.id)) return;

      const entry = content.entries.create({ collectionID, templateID });

      startRenaming(markCreated(entry?.id));
      setExpanded((prev) => {
        return prev.includes(collectionID) ? prev : [...prev, collectionID];
      });
    };

    if (canCreateEntry) {
      createOptions.push({
        label: "New entry",
        icon: "i-lucide:file-plus-2",
        disabled: migrating ? "Schema migration in progress" : false,
        onClick: () => createEntry(),
        shortcut: "$mod+e"
      });
    }

    if (canCreateCollection) {
      createOptions.push({
        label: "New collection",
        icon: "i-material-symbols:create-new-folder-outline-rounded",
        disabled: content.hasActiveSchemaMigration(collectionID)
          ? "Schema migration in progress"
          : false,
        onClick: () => {
          if (!collection || content.readOnly(collection.id)) return;

          const newCollection = content.collections.create({ parentID: collectionID });

          startRenaming(markCreated(newCollection?.id));
          setExpanded((prev) => {
            return prev.includes(collectionID) ? prev : [...prev, collectionID];
          });
        },
        shortcut: "$mod+shift+c"
      });
    }

    if (templates.length) {
      createOptions.push({
        label: "New from template",
        icon: "i-lucide:layout-grid-plus",
        disabled: migrating ? "Schema migration in progress" : false,
        items: templates.map((template) => ({
          label: template.name,
          icon: "i-lucide:file-text",
          onClick: () => createEntry(template.id)
        }))
      });
    }

    return createOptions;
  };
  const canCreate = () => {
    return (
      !content.offline() &&
      !inTrash() &&
      (content.canEntry(collectionID, "entry:create") ||
        content.canCollection(collectionID, "collection:create-child"))
    );
  };
  const createDropdownOptions = createMemo(() => {
    return createMenuOpened() ? [getCreateOptions()] : [];
  });
  // Built only while the menu is open; every row's queries would otherwise run on each change.
  const dropdownOptions = createMemo(() => {
    if (!menuOpened()) return [];

    const opts: Array<Array<MenuItem | (() => JSX.Element)>> = [];
    const selectedCount = selection().length;
    const isMulti = selectedCount > 1;
    const selectedIDs = isMulti ? selection() : [collectionID];
    const selected = content.tree.splitIDs({ ids: selectedIDs });
    const containsOnlyWorkingContent =
      selected.collections.length + selected.entries.length === selectedIDs.length;
    const collection = content.collections.get({ collectionID });
    const selectedCollections = selection().flatMap((id) => {
      const selectedCollection = content.collections.get({ collectionID: id });

      return selectedCollection ? [selectedCollection] : [];
    });
    const targetCollections = isMulti ? selectedCollections : collection ? [collection] : [];
    const collectionsOnly = targetCollections.length === selectedCount;
    const publishingEnabled = targetCollections.every((selectedCollection) => {
      return content.isCollectionPublishingEnabled(selectedCollection.id);
    });
    const publishingRoot = targetCollections.some((selectedCollection) => {
      return content.isCollectionPublishingRoot(selectedCollection.id);
    });
    const publishingTarget = {
      ids: targetCollections.map((selectedCollection) => selectedCollection.id),
      type: "collection" as const
    };
    const canConfigurePublishing =
      targetCollections.every((selectedCollection) => {
        return content.canCollection(selectedCollection.id, "collection:set-publishing");
      }) &&
      content.publishing() !== null &&
      !content.offline() &&
      !content.syncing();
    const canPublish = targetCollections.every((selectedCollection) => {
      return content.canCollection(selectedCollection.id, "publishing:publish-tree");
    });
    const collections = content.collectionsCollection().find().fetch();
    const entries = content.entriesCollection().find().fetch();
    const canUnpublish = targetCollections.every((selectedCollection) => {
      const subtreeCollectionIDs = new Set(
        collections
          .filter((subtreeCollection) => {
            return (
              subtreeCollection.id === selectedCollection.id ||
              subtreeCollection.ancestors.includes(selectedCollection.id)
            );
          })
          .map(({ id }) => id)
      );
      const containsPublishedCollection = collections.some((subtreeCollection) => {
        return (
          subtreeCollectionIDs.has(subtreeCollection.id) &&
          Boolean(publishing.getPublishedCollectionRoot(subtreeCollection.id))
        );
      });
      const containsPublishedEntry = entries.some((entry) => {
        return (
          Boolean(entry.collectionID && subtreeCollectionIDs.has(entry.collectionID)) &&
          Boolean(publishing.getPublishedEntryRoot(entry.id))
        );
      });

      return (
        !publishing.statusLoading() &&
        !publishing.statusError() &&
        (containsPublishedCollection || containsPublishedEntry) &&
        content.canCollection(selectedCollection.id, "publishing:unpublish-tree")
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
      const canEditCollection = Boolean(
        collection && content.canCollection(collection.id, "collection:update")
      );
      const schema = collection ? content.schemas.get(collection.id) : null;

      if (!content.offline() && content.getSchemaMigration(collectionID)) {
        opts.push([() => <ExplorerSchemaMigrationMenu collectionID={collectionID} />]);
      }

      const collectionOptions: MenuItem[] = [
        {
          label: "Copy ID",
          icon: "i-lucide:copy",
          shortcut: "$mod+alt+c",
          onClick: () => {
            void copyText(collectionID, {
              success: "ID copied to clipboard",
              fallback: { title: "Copy ID manually" }
            });
          }
        }
      ];

      const builtIn = content.collections.isBuiltIn({ collectionID });

      if (canEditCollection && !builtIn && !content.offline()) {
        collectionOptions.push({
          label: "Rename collection",
          icon: "i-lucide:pencil",
          disabled: migrationDisabled,
          onClick: () => {
            if (!collection || content.readOnly(collection.id)) return;

            startRenaming(collectionID);
          },
          shortcut: "f2"
        });
      }

      opts.push(collectionOptions);

      if (content.offline()) return opts;

      const schemaOptions: MenuItem[] = [];

      if (schema) {
        schemaOptions.push({
          label: "Edit schema",
          icon: "i-tabler:pyramid",
          onClick: () => {
            setMenuOpened(false);
            navigate(`/${params.workspaceID || ""}/${schema.id}`);
          }
        });

        if (collection && canEditCollection && !content.offline() && !content.syncing()) {
          schemaOptions.push({
            label: "Remove schema",
            icon: "i-tabler:pyramid-off",
            disabled: migrationDisabled,
            onClick: () => {
              setMenuOpened(false);
              schemaActions.remove({
                collectionID: collection.id,
                collectionName: collection.name,
                schemaID: schema.id
              });
            }
          });
        }
      } else if (canEditCollection && !builtIn && !content.offline() && !content.syncing()) {
        schemaOptions.push({
          label: "Add schema",
          icon: "i-tabler:pyramid-plus",
          disabled: migrationDisabled,
          onClick: () => {
            if (!collection) return;

            setMenuOpened(false);
            void content.schemas
              .create(collection.id)
              .then((createdSchema) => {
                navigate(`/${params.workspaceID || ""}/${createdSchema.id}`);
              })
              .catch((error) => {
                console.error(error);
                notify({ type: "error", text: "Failed to add schema" });
              });
          }
        });
      }

      if (schemaOptions.length > 0) opts.push(schemaOptions);

      const createOptions = getCreateOptions();

      if (createOptions.length > 0) opts.push(createOptions);

      const isPro = currentWorkspace()?.subscriptionPlan === "pro";

      // Guests can get access to any collection.
      const canManageAccess =
        collection &&
        (canManageGuests() ||
          content.canCollection(collection.id, "collection:set-restricted") ||
          content.canCollection(collection.id, "collection:manage-restricted-access"));

      if (canManageAccess) {
        const restrictionRoot = content.collections.isRestrictionRoot({ collectionID });
        const requiresPro = !restrictionRoot && !isPro;
        const canManageAssignments =
          canManageGuests() ||
          (restrictionRoot &&
            isPro &&
            content.canCollection(collection.id, "collection:manage-restricted-access"));

        if (!requiresPro) {
          const restrictedOptions: MenuItem[] = [];

          if (canManageAssignments) {
            restrictedOptions.push({
              label: "Manage access",
              icon: "i-lucide:shield",
              disabled: migrationDisabled,
              onClick: () => {
                setMenuOpened(false);
                closeMobileDropdowns();
                navigate(`/${params.workspaceID || ""}/${encodeURIComponent(collection.id)}`);
              }
            });
          }

          if (content.canCollection(collection.id, "collection:set-restricted")) {
            restrictedOptions.push({
              label: restrictionRoot ? "Derestrict access" : "Restrict access",
              icon: restrictionRoot ? "i-lucide:lock-open" : "i-lucide:lock",
              disabled: migrationDisabled,
              onClick: () => {
                void content.collections
                  .setRestricted({
                    collectionID: collection.id,
                    restricted: !restrictionRoot
                  })
                  .catch((error) => {
                    console.error(error);
                    notify({
                      type: "error",
                      text: restrictionRoot
                        ? "Failed to remove access restriction"
                        : "Failed to restrict collection"
                    });
                  });
              }
            });
          }

          if (restrictedOptions.length > 0) {
            opts.push(restrictedOptions);
          }
        }
      }
    }

    const selectsHidden = selected.collections.some((id) => {
      return content.collections.isHidden({ collectionID: id });
    });

    if (collectionsOnly && !selectsHidden && content.publishing() !== null) {
      const publishingOptions: MenuItem[] = [];

      if (!publishingEnabled && canConfigurePublishing) {
        publishingOptions.push({
          label: isMulti
            ? `Enable publishing for ${selectedCount} collections`
            : "Enable publishing",
          icon: "i-lucide:radio",
          onClick: () => {
            publishingActions.open("enable", publishingTarget);
          }
        });
      }

      if (
        publishingEnabled &&
        canPublish &&
        publishingActions.hasPendingChanges(publishingTarget)
      ) {
        publishingOptions.push({
          label: isMulti ? `Publish ${selectedCount} collections` : "Publish collection",
          icon: "i-material-symbols:publish-rounded",
          onClick: () => publishingActions.open("publish", publishingTarget)
        });
      }

      if (publishingActions.canRevert(publishingTarget)) {
        publishingOptions.push({
          label: isMulti
            ? `Revert pending changes for ${selectedCount} collections`
            : "Revert pending changes",
          icon: "i-lucide:undo-2",
          disabled: publishingActions.revertPending(),
          onClick: () => publishingActions.openRevert(publishingTarget)
        });
      }

      if (canUnpublish) {
        publishingOptions.push({
          label: isMulti ? `Unpublish ${selectedCount} collections` : "Unpublish collection",
          icon: "i-material-symbols:unpublished-outline-rounded",
          onClick: () => publishingActions.open("unpublish", publishingTarget)
        });
      }

      if (publishingRoot && canConfigurePublishing) {
        publishingOptions.push({
          label: isMulti
            ? `Disable publishing for ${selectedCount} collections`
            : "Disable publishing",
          icon: "i-lucide:radio-off",
          onClick: () => {
            publishingActions.open("disable", publishingTarget);
          }
        });
      }

      if (publishingOptions.length > 0) {
        opts.push(publishingOptions);
      }
    }

    const canDelete =
      containsOnlyWorkingContent &&
      selected.collections.every((id) => {
        return (
          content.canCollection(id, "collection:delete") &&
          !content.collections.isBuiltIn({ collectionID: id })
        );
      }) &&
      selected.entries.every((id) => {
        const entry = content.entries.get({ entryID: id });

        return content.canEntry(entry?.collectionID || null, "entry:delete");
      });

    if (!isMulti && !content.offline()) {
      const pageItems = extensionPageItems.getItems(collectionID);

      if (pageItems.length) opts.push(pageItems);
    }

    if (canDelete) {
      opts.push([
        {
          label: isMulti ? `Delete ${selectedCount} items` : "Delete",
          icon: "i-lucide:trash",
          color: "danger",
          disabled: migrationBlocked ? "Schema migration in progress" : false,
          onClick: () => {
            const selectedIDs = selection();

            if (!canDelete || content.offline() || content.syncing()) return;

            content.tree.delete({ ids: isMulti ? selectedIDs : [collectionID] });
            setSelection([]);
          },
          shortcut: "$mod+backspace"
        }
      ]);
    }

    return opts;
  });

  createEffect(
    on([menuOpened, createMenuOpened], (opened) => {
      if (!opened.some(Boolean) || selection().includes(collectionID)) return;

      setSelection([collectionID]);
    })
  );

  return {
    canCreate,
    createDropdownOptions,
    createMenuOpened,
    dropdownOptions,
    menuOpened,
    setCreateMenuOpened,
    setMenuOpened
  };
};

export { useCollectionMenu };
