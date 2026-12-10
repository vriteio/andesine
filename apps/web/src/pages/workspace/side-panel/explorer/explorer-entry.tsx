import { Spinner } from "@andesine/components";
import { TreeItem } from "@andesine/components/tree";
import {
  ExplorerIconBadge,
  ExplorerItemIcon,
  ExplorerItemMenu,
  ExplorerItemRow,
  ExplorerOpenedIndicator
} from "./explorer-item-parts";
import clsx from "clsx";
import { type Component, createMemo, Show } from "solid-js";
import { MAX_CONTENT_NAME_LENGTH, normalizeEntryName } from "#web/lib/validation";
import { useWorkspace } from "#web/context/workspace";
import { usePublishing } from "#web/context/publishing";
import { useNotify } from "#web/context/notifications";
import { useExplorerEntry, type ExplorerEntryProps } from "./use-explorer-entry";

const ExplorerEntry: Component<ExplorerEntryProps> = (props) => {
  const { content: workspaceContent } = useWorkspace();
  const publishing = usePublishing();
  const notify = useNotify();
  const {
    closestEdge,
    content,
    dropdownOptions,
    setElementRef,
    handleClick,
    isSelected,
    menuOpened,
    opened,
    selection,
    setMenuOpened,
    swipe
  } = useExplorerEntry(props);
  const reverting = () => publishing.isEntryReverting(props.entry.id);
  const publishingStatus = createMemo(() => publishing.getEntryPublishingStatus(props.entry.id));
  const canEdit = () => {
    return workspaceContent.canEntry(props.entry.collectionID || null, "entry:update");
  };
  const publishingLabel = () => {
    const status = publishingStatus();
    const defaultChannel = publishing.channel() === "published";
    const channelName = publishing.getChannelName();
    const moved = publishing.getEntryOverlayByEntryID(props.entry.id)?.reason === "moved";

    if (status === "loading") {
      return defaultChannel ? "Loading publishing status" : `Loading ${channelName} status`;
    }

    if (status === "error") {
      return defaultChannel ? "Publishing status unavailable" : `${channelName} status unavailable`;
    }

    if (status === "published") return defaultChannel ? "Published" : `Published to ${channelName}`;

    if (publishing.isEntryNeverPublished(props.entry.id)) {
      return defaultChannel ? "Not published" : `Not published in ${channelName}`;
    }

    if (moved) {
      return defaultChannel ? "Moved, pending changes" : `Moved, pending changes in ${channelName}`;
    }

    return defaultChannel ? "Pending changes" : `Pending changes in ${channelName}`;
  };
  const publishingBadge = () => {
    const status = publishingStatus();

    return status && status !== "outside" && status !== "loading" && status !== "published";
  };

  return (
    <ExplorerItemRow kind="entry" swipe={swipe} topLevel={props.topLevel} dropEdge={closestEdge()}>
      <TreeItem
        class="!overflow-visible text-row"
        id={props.entry.id}
        label={props.entry.name}
        topLevel={props.topLevel}
        icon={
          <ExplorerItemIcon icon="i-lucide:file-text" highlighted={isSelected(props.entry.id)}>
            <Show when={publishingBadge()}>
              <ExplorerIconBadge
                label={publishingLabel()}
                position="top-left"
                icon={clsx(
                  "h-2.5 w-2.5 i-lucide:radio",
                  publishingStatus() === "error" && "text-red-500",
                  publishingStatus() === "unpublished" &&
                    (publishing.isEntryNeverPublished(props.entry.id)
                      ? "text-gray-500"
                      : "text-amber-500")
                )}
              />
            </Show>
          </ExplorerItemIcon>
        }
        selectable
        ref={setElementRef}
        onClick={handleClick}
        onRename={(name) => {
          if (reverting() || content.readOnly(props.entry.collectionID || null)) return;

          content.entries
            .update({
              entryID: props.entry.id,
              updates: { name: normalizeEntryName(name) }
            })
            .catch(() => notify({ type: "error", text: "Failed to rename entry" }));
        }}
        validateName={(name) => {
          return workspaceContent.validateName({
            id: props.entry.id,
            parentID: props.entry.collectionID,
            kind: "entry",
            name
          });
        }}
        labelMaxLength={MAX_CONTENT_NAME_LENGTH}
        actions={
          <Show
            when={!reverting()}
            fallback={
              <div class="flex h-7 w-7 items-center justify-center">
                <Spinner class="h-4 w-4" color="primary" />
              </div>
            }
          >
            <ExplorerItemMenu
              title={props.entry.name}
              items={dropdownOptions()}
              swipe={swipe}
              menuOpened={menuOpened()}
              setMenuOpened={setMenuOpened}
              pinned={opened()}
              hidden={selection().length > 1}
              class={opened() ? "w-7" : undefined}
            />
            <Show when={opened() && !menuOpened()}>
              <ExplorerOpenedIndicator
                icon={canEdit() ? "i-lucide:pencil" : "i-lucide:eye"}
                hideOnHover={selection().length <= 1}
              />
            </Show>
          </Show>
        }
      />
    </ExplorerItemRow>
  );
};

export { ExplorerEntry };
