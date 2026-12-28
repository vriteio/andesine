import { isOpenSuggestion } from "@andesine/editor";
import { revalidate, useNavigate, useSearchParams } from "@solidjs/router";
import { useNotify } from "#web/context/notifications";
import { usePalette } from "#web/context/palette";
import { usePublishing } from "#web/context/publishing";
import { useWorkspace } from "#web/context/workspace";
import { client } from "#web/lib/api";
import { versionHistoryQuery } from "#web/lib/data";
import { useComments } from "../../comments/context";
import { EDITING_MODE, SUGGESTING_MODE } from "../../editing-mode-menu";
import { useContentActions } from "../../side-panel/explorer/content-actions";
import { useMoveActions } from "../../side-panel/explorer/move-actions";
import { usePublishingActions } from "../../side-panel/explorer/publishing-actions";
import { MAX_VERSION_NAME_LENGTH } from "../../version-dialogs";
import {
  type Command,
  confirmWith,
  getExtensionPageCommands,
  onlyIf,
  type PaletteOption,
  toPaletteOptions,
  withGroup
} from "./command";

const TOP_LEVEL_ID = "top";
const MODE_OPTIONS = [
  { value: "editing", ...EDITING_MODE },
  { value: "suggesting", ...SUGGESTING_MODE }
];

const useEntryCommands = () => {
  const [, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const notify = useNotify();
  const { openEntryID } = usePalette();
  const publishing = usePublishing();
  const comments = useComments();
  const contentActions = useContentActions();
  const moveActions = useMoveActions();
  const publishingActions = usePublishingActions();
  const { content, currentWorkspace, workspaceID } = useWorkspace();
  const entry = () => content.entries.get({ entryID: openEntryID() ?? "" });
  const collectionID = () => entry()?.collectionID ?? null;
  const getMoveTargets = (entryID: string): PaletteOption[] => {
    const collections = content.collectionsCollection().find().fetch();
    const names = new Map(collections.map(({ id, name }) => [id, name]));
    const canMoveTo = (id: string | null) => {
      return (
        id !== collectionID() &&
        content.canEntry(id, "entry:create") &&
        !content.hasActiveSchemaMigration(id) &&
        content.tree.canMove({ entryIDs: [entryID], collectionIDs: [], collectionID: id })
      );
    };

    return [
      ...(canMoveTo(null)
        ? [
            {
              id: TOP_LEVEL_ID,
              label: "Top level",
              icon: "i-lucide:hexagon",
              image: currentWorkspace()?.logo
            }
          ]
        : []),
      ...collections
        .filter(({ id }) => content.collections.get({ collectionID: id }) && canMoveTo(id))
        .map(({ id, name, ancestors }) => {
          const path = [...ancestors.flatMap((ancestor) => names.get(ancestor) ?? []), name];

          return {
            id,
            label: path.join(" / "),
            path,
            icon: "i-material-symbols:folder-rounded"
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label))
    ];
  };
  const moveEntry = (entryID: string, targetID: string) => {
    const target = targetID === TOP_LEVEL_ID ? null : targetID;

    moveActions.submit({
      entryIDs: [entryID],
      collectionIDs: [],
      parentID: target,
      execute: (confirmedDataLoss) => {
        return moveActions.moveEntries({
          entryIDs: [entryID],
          collectionID: target,
          confirmedDataLoss
        });
      }
    });
  };
  const renameEntry = async (entryID: string, name: string) => {
    try {
      await content.entries.update({ entryID, updates: { name } });
    } catch (error) {
      console.error(error);
      notify({ type: "error", text: "Failed to rename the entry" });
    }
  };
  const createVersion = async (entryID: string, name: string) => {
    try {
      await client.versions.create({ entryID, name: name || undefined });
      notify({ type: "success", text: "Version created" });
      await revalidate(versionHistoryQuery.key);
    } catch (error) {
      console.error(error);
      notify({ type: "error", text: "Failed to create version" });
    }
  };

  return (): Command[] => {
    const current = entry();
    const canEdit = !content.syncing() && !content.hasActiveSchemaMigration(collectionID());

    if (!current) return [];

    const { id, name } = current;
    const target = { ids: [id], type: "entry" as const };
    const channelName = publishing.getChannelName();
    const canUpdate = content.canEntry(collectionID(), "entry:update");
    const canMove = content.canEntry(collectionID(), "entry:move");
    const canComment = content.canEntry(collectionID(), "comment:create");
    const canPublish =
      publishing.getEntryPublishingStatus(id) === "unpublished" &&
      content.canEntry(collectionID(), "publishing:publish");
    const canUnpublish =
      publishing.getPublishedEntryRoot(id) &&
      content.canEntry(collectionID(), "publishing:unpublish");
    const hasSuggestions = (comments.comments()?.threads ?? []).some(isOpenSuggestion);
    const suggestionsShown = comments.suggestionsShown();
    const mode = MODE_OPTIONS[comments.suggesting() ? 1 : 0]!;

    return withGroup(name || "Untitled", [
      ...onlyIf(canEdit && canPublish, {
        id: "publish_entry",
        label: "Publish current",
        icon: "i-material-symbols:publish-rounded",
        hint: channelName,
        run: () => publishingActions.open("publish", target)
      }),
      ...onlyIf(canEdit && canUpdate, {
        id: "rename_entry",
        label: "Rename entry",
        icon: "i-lucide:pencil",
        shortcut: "f2",
        input: { placeholder: "New name", value: name },
        run: (input) => renameEntry(id, input)
      }),
      ...onlyIf(canEdit && canMove && getMoveTargets(id).length, {
        id: "move_entry",
        label: "Move entry",
        icon: "i-lucide:folder-input",
        input: { placeholder: "Move to", options: () => getMoveTargets(id) },
        run: (input) => moveEntry(id, input)
      }),
      ...onlyIf(content.canEntry(collectionID(), "entry:share"), {
        id: "share_entry",
        label: "Share",
        keywords: "link public",
        icon: "i-tabler:world-share",
        description: "Opens the share settings of the open entry",
        run: () => setSearchParams({ share: "1" }, { replace: true })
      }),
      {
        id: "copy_entry_id",
        label: "Copy ID",
        icon: "i-lucide:copy",
        shortcut: "$mod+alt+c",
        run: () => contentActions.copyID(id)
      },
      ...onlyIf(contentActions.canSaveAsTemplate(id), {
        id: "save_as_template",
        label: "Save as template",
        icon: "i-lucide:layout-template",
        run: () => contentActions.saveAsTemplate(id)
      }),
      ...onlyIf(canEdit && content.canEntry(collectionID(), "version:create"), {
        id: "create_version",
        label: "Create version",
        keywords: "save history",
        icon: "i-lucide:history",
        input: {
          placeholder: "Version name (optional)",
          maxLength: MAX_VERSION_NAME_LENGTH,
          optional: true
        },
        run: (input) => createVersion(id, input)
      }),
      ...onlyIf(canUpdate && canComment, {
        id: "switch_mode",
        label: "Switch mode",
        icon: mode.icon,
        hint: mode.label,
        description: "Switches the member's edits of the open entry between direct and suggested",
        searchable: true,
        input: {
          placeholder: "Choose a mode",
          options: () => toPaletteOptions(MODE_OPTIONS, mode.icon, mode.value)
        },
        run: (input) => comments.setSuggesting(input === "suggesting")
      }),
      ...onlyIf(canComment && hasSuggestions, {
        id: "toggle_suggestions",
        label: suggestionsShown ? "Hide suggestions" : "Show suggestions",
        keywords: "show hide",
        icon: suggestionsShown ? "i-lucide:eye-off" : "i-lucide:eye",
        description: "Shows or hides the suggestions in the open entry",
        run: () => comments.setSuggestionsShown(!suggestionsShown)
      }),
      ...getExtensionPageCommands({
        context: "entry",
        workspaceID: workspaceID(),
        ids: { entryID: id },
        open: navigate
      }),
      ...onlyIf(canEdit && publishingActions.canRevert(target), {
        id: "revert_entry",
        label: "Revert pending changes",
        icon: "i-lucide:undo-2",
        hint: channelName,
        input: confirmWith(`Go back to the version in ${channelName}?`, "i-lucide:undo-2"),
        run: () => publishingActions.openRevert(target)
      }),
      ...onlyIf(canEdit && canUnpublish, {
        id: "unpublish_entry",
        label: "Unpublish",
        icon: "i-material-symbols:unpublished-outline-rounded",
        hint: channelName,
        input: confirmWith(
          `Unpublish from ${channelName}?`,
          "i-material-symbols:unpublished-outline-rounded"
        ),
        run: () => publishingActions.open("unpublish", target)
      }),
      ...onlyIf(canEdit && content.canEntry(collectionID(), "entry:delete"), {
        id: "delete_entry",
        label: "Delete",
        icon: "i-lucide:trash",
        shortcut: "$mod+backspace",
        run: () => {
          content.tree.delete({ ids: [id] });
          notify({ type: "success", text: `Moved ${name} to the trash` });
        }
      })
    ]);
  };
};

export { useEntryCommands };
