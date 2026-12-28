import {
  type Card,
  DropdownArea,
  DropdownMenu,
  IconButton,
  type MenuItem,
  Spinner,
  Tooltip
} from "@andesine/components";
import { TreeItem, useTree } from "@andesine/components/tree";
import { usePublishing } from "#web/context/publishing";
import { useWorkspace } from "#web/context/workspace";
import {
  getPublishingEntryOverlayID,
  type PendingPublishingEntryOverlay,
  type PublishingEntryOverlay
} from "#web/lib/data";
import { useNavigate, useParams, useSearchParams } from "@solidjs/router";
import clsx from "clsx";
import {
  type Component,
  type ComponentProps,
  createEffect,
  createSignal,
  on,
  Show
} from "solid-js";
import { withWorkspacePanelParams } from "../../panel-navigation";
import { EXPLORER_GESTURE_PROPS } from "./explorer-dnd";
import { usePublishingActions } from "./publishing-actions";

interface OverlayEntryProps {
  entry: OverlayEntryData;
  topLevel?: boolean;
}

type OverlayEntryData = PendingPublishingEntryOverlay | PublishingEntryOverlay;

const getOverlayEntryPath = (workspaceID: string, entry: PublishingEntryOverlay): string => {
  const searchParams = new URLSearchParams({
    snapshotID: entry.snapshotID,
    version: entry.versionID
  });

  if (entry.channel !== "published") searchParams.set("channel", entry.channel);

  return `/${workspaceID}/${entry.entryID}?${searchParams.toString()}`;
};

const OverlayEntry: Component<OverlayEntryProps> = (props) => {
  const { workspaceID } = useWorkspace();
  const publishing = usePublishing();
  const publishingActions = usePublishingActions();
  const navigate = useNavigate();
  const params = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const [{ isSelected, selection }, { setSelection }] = useTree();
  const [menuOpened, setMenuOpened] = createSignal(false);
  const confirmedEntry = () => {
    return "snapshotID" in props.entry ? props.entry : undefined;
  };
  const loading = () => {
    return !confirmedEntry() || publishing.isEntryReverting(props.entry.entryID);
  };
  const overlayID = () => getPublishingEntryOverlayID(props.entry);
  const opened = () => {
    const entry = confirmedEntry();

    return Boolean(
      entry && params.slug === entry.entryID && searchParams.snapshotID === entry.snapshotID
    );
  };
  // A selection of deleted entries acts as one, as working entries do.
  const getTargetEntries = (entry: PublishingEntryOverlay) => {
    const selected = selection().includes(overlayID()) ? selection() : [];
    const entries = selected.flatMap((id) => publishing.getEntryOverlay(id) ?? []);

    return entries.length > 1 && entries.length === selected.length ? entries : [entry];
  };
  const dropdownOptions = (): MenuItem[][] => {
    const entry = confirmedEntry();
    const options: MenuItem[] = [];

    if (!entry) return [];

    const targetEntries = getTargetEntries(entry);
    const count = targetEntries.length;
    const revertTarget = {
      ids: targetEntries.map(getPublishingEntryOverlayID),
      type: "entry" as const
    };
    const unpublishTarget = {
      ids: [...new Set(targetEntries.map(({ entryID }) => entryID))],
      type: "entry" as const
    };

    if (publishingActions.canRevert(revertTarget)) {
      options.push({
        label: count > 1 ? `Revert pending changes for ${count} entries` : "Revert pending changes",
        icon: "i-lucide:undo-2",
        disabled: publishingActions.revertPending(),
        onClick: () => publishingActions.openRevert(revertTarget, () => setSelection([]))
      });
    }

    if (targetEntries.every(({ canUnpublish }) => canUnpublish)) {
      options.push({
        label: count > 1 ? `Unpublish ${count} entries` : "Unpublish",
        icon: "i-material-symbols:unpublished-outline-rounded",
        onClick: () => publishingActions.open("unpublish", unpublishTarget, entry.channel)
      });
    }

    return options.length > 0 ? [options] : [];
  };
  const open = () => {
    const entry = confirmedEntry();

    if (!entry) return;

    navigate(withWorkspacePanelParams(getOverlayEntryPath(workspaceID(), entry), searchParams));
  };

  createEffect(
    on(menuOpened, (opened) => {
      if (!opened || selection().includes(overlayID())) return;

      setSelection([overlayID()]);
    })
  );

  return (
    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
      <div class="flex min-h-7.5 w-full" data-explorer-item="entry">
        <TreeItem
          class="!overflow-visible text-row"
          id={overlayID()}
          label={props.entry.name}
          topLevel={props.topLevel}
          selectable
          dataAttributes={{ entry: props.entry.entryID }}
          keyboardMenu={dropdownOptions().flat()}
          onClick={open}
          onOpenMenu={() => {
            if (!loading()) setMenuOpened(true);
          }}
          icon={
            <div class="relative flex h-full w-full items-center justify-center">
              <div
                class={clsx(
                  "h-5 w-5 text-base-400 i-lucide:file-text",
                  isSelected(overlayID()) && "bg-gradient-to-tr"
                )}
              />
              <Tooltip
                content={
                  props.entry.reason === "deleted" ? "Pending removal" : "Moved, pending removal"
                }
                placement="right"
                fixed
                wrapperClass="absolute -top-0.5 -left-0.5 h-3 w-3"
              >
                <div class="flex h-3 w-3 items-center justify-center rounded-lg bg-base-100/80">
                  <div
                    class={clsx(
                      "flex h-2.5 w-2.5 items-center justify-center i-lucide:radio",
                      props.entry.reason === "deleted" ? "text-red-500" : "text-amber-500"
                    )}
                  />
                </div>
              </Tooltip>
            </div>
          }
          renderLabel={(label) => <span class="flex min-w-0 flex-1 line-through">{label}</span>}
          actions={
            <Show
              when={!loading()}
              fallback={
                <div class="flex h-7 w-7 items-center justify-center">
                  <Spinner class="h-4 w-4" color="primary" />
                </div>
              }
            >
              <Show
                when={dropdownOptions().length > 0}
                fallback={
                  <Show when={opened()}>
                    <div class="absolute right-0 top-0.25 hidden h-7 w-7 items-center justify-center media-mouse:flex media-mouse:group-hover:hidden">
                      <div class="h-3.5 w-3.5 bg-gradient-to-tr from-secondary via-primary to-secondary i-lucide:eye" />
                    </div>
                  </Show>
                }
              >
                <DropdownMenu
                  title={props.entry.name}
                  cardProps={
                    {
                      "class": "w-52",
                      "data-tree-interaction": ""
                    } as Partial<ComponentProps<typeof Card>>
                  }
                  items={dropdownOptions()}
                  opened={menuOpened()}
                  mobileSheetDragFromContent={false}
                  portal={false}
                  setOpened={setMenuOpened}
                  onClick={(event) => event.stopPropagation()}
                  trigger={() => (
                    <Show when={selection().length <= 1} fallback={<div />}>
                      <div
                        class={clsx(
                          "shrink-0",
                          opened()
                            ? !menuOpened() &&
                                "opacity-20 media-mouse:opacity-0 media-mouse:group-hover:opacity-100"
                            : !menuOpened() &&
                                "opacity-20 media-mouse:hidden media-mouse:group-hover:flex media-mouse:group-hover:opacity-100"
                        )}
                      >
                        <IconButton
                          data-explorer-menu-trigger
                          icon="i-lucide:ellipsis-vertical"
                          class="h-7 w-7"
                          iconProps={{ class: "h-4.5 w-4.5" }}
                          variant="ghost"
                        />
                      </div>
                    </Show>
                  )}
                />
                <Show when={opened() && !menuOpened()}>
                  <div
                    class={clsx(
                      "absolute right-0 top-0.25 hidden h-7 w-7 items-center justify-center media-mouse:flex",
                      selection().length <= 1 && "media-mouse:group-hover:hidden"
                    )}
                  >
                    <div class="h-3.5 w-3.5 bg-gradient-to-tr from-secondary via-primary to-secondary i-lucide:eye" />
                  </div>
                </Show>
              </Show>
            </Show>
          }
        />
      </div>
    </DropdownArea>
  );
};

export { getOverlayEntryPath, OverlayEntry };
export type { OverlayEntryProps };
