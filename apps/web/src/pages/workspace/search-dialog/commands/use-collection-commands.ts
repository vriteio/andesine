import { useNavigate } from "@solidjs/router";
import { useNotify } from "#web/context/notifications";
import { usePublishing } from "#web/context/publishing";
import { useWorkspace } from "#web/context/workspace";
import { normalizeCollectionName } from "#web/lib/validation/content-name";
import { useContentActions } from "../../side-panel/explorer/content-actions";
import { usePublishingActions } from "../../side-panel/explorer/publishing-actions";
import { useSchemaActions } from "../../side-panel/explorer/schema-actions";
import { usePanelContext } from "../../use-panel-context";
import { type Command, confirmWith, getExtensionPageCommands, onlyIf, withGroup } from "./command";
import { useOpenPage } from "./use-open-page";

const useCollectionCommands = () => {
  const navigate = useNavigate();
  const notify = useNotify();
  const openPage = useOpenPage();
  const panelContext = usePanelContext();
  const publishing = usePublishing();
  const contentActions = useContentActions();
  const publishingActions = usePublishingActions();
  const schemaActions = useSchemaActions();
  const { content, workspaceID } = useWorkspace();
  const renameCollection = (collectionID: string, name: string) => {
    const parentID = content.collections.get({ collectionID })?.ancestors.at(-1);
    const error = content.validateName({ id: collectionID, parentID, kind: "collection", name });

    if (error) {
      notify({ type: "error", text: error });

      return;
    }

    content.collections.update({
      collectionID,
      updates: { name: normalizeCollectionName(name) }
    });
  };
  const getPublishingCommands = (id: string): Command[] => {
    const target = { ids: [id], type: "collection" as const };
    const channelName = publishing.getChannelName();
    const isEnabled = content.isCollectionPublishingEnabled(id);
    const canConfigure = content.canCollection(id, "collection:set-publishing");
    const canPublish =
      isEnabled &&
      content.canCollection(id, "publishing:publish-tree") &&
      publishingActions.hasPendingChanges(target);

    if (content.syncing() || content.publishing() === null) return [];

    return [
      ...onlyIf(!isEnabled && canConfigure, {
        id: "enable_publishing",
        label: "Enable publishing",
        icon: "i-lucide:radio",
        run: () => publishingActions.open("enable", target)
      }),
      ...onlyIf(canPublish, {
        id: "publish_collection",
        label: "Publish collection",
        icon: "i-material-symbols:publish-rounded",
        hint: channelName,
        run: () => publishingActions.open("publish", target)
      }),
      ...onlyIf(publishingActions.canRevert(target), {
        id: "revert_collection",
        label: "Revert pending changes",
        icon: "i-lucide:undo-2",
        hint: channelName,
        input: confirmWith(`Go back to the versions in ${channelName}?`, "i-lucide:undo-2"),
        run: () => publishingActions.openRevert(target)
      }),
      ...onlyIf(publishingActions.canUnpublishCollection(id), {
        id: "unpublish_collection",
        label: "Unpublish collection",
        icon: "i-material-symbols:unpublished-outline-rounded",
        hint: channelName,
        run: () => publishingActions.open("unpublish", target)
      }),
      ...onlyIf(content.isCollectionPublishingRoot(id) && canConfigure, {
        id: "disable_publishing",
        label: "Disable publishing",
        icon: "i-lucide:radio-off",
        run: () => publishingActions.open("disable", target)
      })
    ];
  };

  return (): Command[] => {
    const collection = content.collections.get({
      collectionID: panelContext().collectionID ?? ""
    });

    if (!collection) return [];

    const { id, name } = collection;
    const schema = content.schemas.get(id);
    const access = contentActions.getAccess(id);
    const accessIcon = access.restricted ? "i-lucide:lock-open" : "i-lucide:lock";
    const isBuiltIn = content.collections.isBuiltIn({ collectionID: id });
    const isHidden = content.collections.isHidden({ collectionID: id });
    const isMigrating = content.hasActiveSchemaMigration(id, true);
    const canUpdate = !isMigrating && content.canCollection(id, "collection:update");
    const canDelete = !isMigrating && content.canCollection(id, "collection:delete");

    return withGroup(name || "Untitled", [
      {
        id: "copy_collection_id",
        label: "Copy ID",
        icon: "i-lucide:copy",
        shortcut: "$mod+alt+c",
        run: () => contentActions.copyID(id)
      },
      ...onlyIf(canUpdate && !isBuiltIn, {
        id: "rename_collection",
        label: "Rename collection",
        icon: "i-lucide:pencil",
        shortcut: "f2",
        input: { placeholder: "New name", value: name },
        run: (input) => renameCollection(id, input)
      }),
      ...onlyIf(schema, {
        id: "edit_schema",
        label: "Edit schema",
        keywords: "fields properties",
        icon: "i-tabler:pyramid",
        run: () => openPage(schema!.id)
      }),
      ...onlyIf(schema && canUpdate && !content.syncing(), {
        id: "remove_schema",
        label: "Remove schema",
        icon: "i-tabler:pyramid-off",
        run: () => {
          schemaActions.remove({ collectionID: id, collectionName: name, schemaID: schema!.id });
        }
      }),
      ...onlyIf(!schema && canUpdate && !isBuiltIn && !content.syncing(), {
        id: "add_schema",
        label: "Add schema",
        keywords: "fields properties",
        icon: "i-tabler:pyramid-plus",
        run: () => contentActions.addSchema(id)
      }),
      ...onlyIf(access.canManage && !isMigrating, {
        id: "manage_access",
        label: "Manage access",
        keywords: "permissions people",
        icon: "i-lucide:shield",
        run: () => openPage(id)
      }),
      ...onlyIf(access.canRestrict && !isMigrating, {
        id: "toggle_restricted",
        label: access.restricted ? "Derestrict access" : "Restrict access",
        keywords: "permissions private",
        icon: accessIcon,
        input: confirmWith(
          access.restricted
            ? "Let all members use the collection again?"
            : "Limit the collection to people with access?",
          accessIcon
        ),
        run: () => contentActions.toggleRestricted(id)
      }),
      ...(isHidden ? [] : getPublishingCommands(id)),
      ...getExtensionPageCommands({
        context: "collection",
        workspaceID: workspaceID(),
        ids: { collectionID: id },
        open: navigate
      }),
      ...onlyIf(canDelete && !isBuiltIn && !content.syncing(), {
        id: "delete_collection",
        label: "Delete",
        icon: "i-lucide:trash",
        shortcut: "$mod+backspace",
        input: confirmWith("Move it and its entries to the trash?", "i-lucide:trash"),
        run: () => {
          content.tree.delete({ ids: [id] });
          notify({ type: "success", text: `Moved ${name} to the trash` });
        }
      })
    ]);
  };
};

export { useCollectionCommands };
