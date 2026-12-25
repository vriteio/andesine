import {
  TreeRoot,
  TreeSelection,
  TreeSkeleton,
  useTree,
  useTreeMarquee
} from "@andesine/components/tree";
import { PanelLayout } from "@andesine/components/fragments";
import { useWorkspace } from "#web/context/workspace";
import {
  createDebounced,
  createRef,
  DropdownArea,
  type MenuItem,
  Shortcut,
  Button
} from "@andesine/components";
import { createSignal, For, onMount, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { ExplorerCollection } from "./explorer-collection";
import { ExplorerProvider, useExplorerView } from "./explorer-context";
import { EXPLORER_GESTURE_PROPS } from "./explorer-dnd";
import { ExplorerEntry } from "./explorer-entry";
import { ExplorerHeaderMenu } from "./explorer-item-parts";
import { ExplorerLazyItem, ExplorerLazyItems } from "./explorer-lazy-item";
import { ExplorerSyncStatusIndicator } from "./explorer-sync-status-indicator";
import { useExplorerActions } from "./use-explorer-actions";
import { useEntryPreload } from "./use-entry-preload";
import { useExplorerDrop } from "./use-explorer-drop";
import { isExplorerMenuElement, useExplorerKeyboard } from "./use-explorer-keyboard";
import clsx from "clsx";
import { PublishingActionsProvider } from "./publishing-actions";
import { SchemaActionsProvider } from "./schema-actions";
import { usePublishing } from "#web/context/publishing";
import { SchemaMigrationFailureDialog } from "../../schema-migration-failure-dialog";
import { OverlayCollection } from "./overlay-collection";
import { OverlayEntry } from "./overlay-entry";
import { sortExplorerCollectionIDs } from "./sort-collections";
import { sortExplorerEntryIDs } from "./sort-entries";

const Explorer = () => {
  const [{ gap, getSelectionGroup, itemHeight }, { setFocusedID }] = useTree();
  const { content, currentWorkspace } = useWorkspace();
  const view = useExplorerView();
  const publishing = usePublishing();
  const actions = useExplorerActions();
  const [dropRef, setDropRef] = createRef<HTMLElement | null>(null);
  const [scrollableContainerRef, setScrollableContainerRef] = createRef<HTMLElement | null>(null);
  const [contentContainerRef, setContentContainerRef] = createRef<HTMLElement | null>(null);
  const [titleRef, setTitleRef] = createRef<HTMLElement | null>(null);
  const [mounted, setMounted] = createSignal(false);
  const [pointerInside, setPointerInside] = createSignal(false);
  const [focusInside, setFocusInside] = createSignal(false);
  const [menuOpened, setMenuOpened] = createSignal(false);
  const [createMenuOpened, setCreateMenuOpened] = createSignal(false);
  const debouncedLoading = createDebounced(content.loading, 100);
  const loading = () => !mounted() || content.loading() || debouncedLoading();

  onMount(() => setMounted(true));
  useEntryPreload();
  const { dialogs: moveDialogs, isDraggedOver } = useExplorerDrop(dropRef);
  const marquee = useTreeMarquee(scrollableContainerRef, contentContainerRef, getSelectionGroup);
  const scrollItemIntoView = (id: string) => {
    const container = scrollableContainerRef();
    const item = container?.querySelector(`[data-lazy-item="${id}"], [data-tree-item="${id}"]`);
    if (!container || !item) return;

    const containerRect = container.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const visibleTop = titleRef()?.getBoundingClientRect().bottom ?? containerRect.top;

    if (itemRect.top < visibleTop) container.scrollTop -= visibleTop - itemRect.top;
    else if (itemRect.bottom > containerRect.bottom)
      container.scrollTop += itemRect.bottom - containerRect.bottom;
  };
  const keyboard = useExplorerKeyboard({
    active: () => pointerInside() || focusInside(),
    getSelectionGroup,
    scrollItemIntoView
  });
  const resetFocus = () => {
    setFocusedID(null);
    keyboard.resetRange();
  };
  const isRenameInteraction = (target: EventTarget | null) => {
    return target instanceof Element && Boolean(target.closest("[data-tree-rename]"));
  };
  const channelCodes = () => {
    const codes = new Set(["published", publishing.channel()]);

    for (const channel of publishing.channels()) codes.add(channel.code);

    return [...codes];
  };
  const hasVisiblePublishing = () => {
    return mounted() && (content.publishing()?.enabledCollectionIDs.size ?? 0) > 0;
  };
  const createOptions = (): MenuItem[] => {
    const createOptions: MenuItem[] = [];

    if (content.offline()) return createOptions;

    if (content.canEntry(null, "entry:create")) {
      createOptions.push({
        label: "New entry",
        icon: "i-lucide:file-plus-2",
        shortcut: "$mod+E",
        onClick: () => actions.createEntry()
      });
    }

    if (content.canCollection(null, "collection:create-child")) {
      createOptions.push({
        label: "New collection",
        icon: "i-material-symbols:create-new-folder-outline-rounded",
        shortcut: "$mod+shift+c",
        onClick: () => actions.createCollection()
      });
    }

    return createOptions;
  };
  const viewOptions = (): MenuItem[] => [
    {
      label: "Show hidden collections",
      icon: "i-lucide:eye",
      selected: view.showHidden(),
      onClick: () => view.setShowHidden(!view.showHidden())
    }
  ];
  const headerOptions = (): MenuItem[][] => {
    if (content.offline()) return [viewOptions()];

    if (!hasVisiblePublishing()) {
      return [createOptions(), viewOptions()].filter((group) => group.length > 0);
    }

    const publishingOptions: MenuItem[] = [
      ...(channelCodes().length > 1
        ? [
            {
              label: `Channel: ${publishing.getChannelName()}`,
              icon: "i-lucide:radio",
              items: [
                { label: "Channel", type: "header" } satisfies MenuItem,
                ...channelCodes().map((code) => ({
                  label: publishing.getChannelName(code),
                  selected: code === publishing.channel(),
                  onClick: () => publishing.setChannel(code)
                }))
              ]
            }
          ]
        : []),
      ...(publishing.channelsError() || publishing.entryOverlaysError() || publishing.statusError()
        ? [
            {
              label: "Retry publishing status",
              icon: "i-lucide:refresh-cw",
              onClick: publishing.retry
            }
          ]
        : [])
    ];

    return [createOptions(), publishingOptions, viewOptions()].filter((group) => group.length > 0);
  };
  const { collections, entries } = content.tree.getLevel({ parentID: null });
  const collectionOverlays = () => publishing.getCollectionOverlaysInParent(null);
  const pendingCollectionOverlays = () => {
    return publishing.getPendingCollectionOverlaysInParent(null);
  };
  const collectionIDs = () => {
    return sortExplorerCollectionIDs({
      collectionOverlays: collectionOverlays(),
      pendingCollectionOverlays: pendingCollectionOverlays(),
      workingCollectionIDs: collections().flatMap(({ id }) => {
        return view.showHidden() || !content.collections.isBuiltIn({ collectionID: id })
          ? [id]
          : [];
      })
    });
  };
  const entryOverlays = () => publishing.getEntryOverlaysInCollection(null);
  const pendingEntryOverlays = () => publishing.getPendingEntryOverlaysInCollection(null);
  const entryIDs = () => {
    return sortExplorerEntryIDs({
      entryOverlays: entryOverlays(),
      pendingEntryOverlays: pendingEntryOverlays(),
      workingEntries: entries()
    });
  };

  return (
    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
      {moveDialogs()}
      <SchemaMigrationFailureDialog />
      <TreeRoot>
        <div
          data-explorer-panel
          data-tree-marquee
          tabIndex={0}
          class="flex min-h-0 flex-1 flex-col items-start justify-center outline-none select-none"
          style={{ "-webkit-touch-callout": "none" }}
          onPointerDown={marquee.onPointerDown}
          onSelectStart={(event) => {
            if (isRenameInteraction(event.target)) return;

            event.preventDefault();
          }}
          onPointerEnter={() => setPointerInside(true)}
          onPointerLeave={(event) => {
            setPointerInside(false);
            if (isExplorerMenuElement(event.relatedTarget)) return;
            if (!focusInside()) resetFocus();
          }}
          onFocusIn={() => setFocusInside(true)}
          onFocusOut={(event) => {
            const next = event.relatedTarget;
            if (next instanceof Node && event.currentTarget.contains(next)) return;
            setFocusInside(false);
            setPointerInside(false);
            if (isExplorerMenuElement(next)) return;
            resetFocus();
          }}
        >
          <PanelLayout
            title="Explorer"
            titleClass="flex-1"
            headerClass="group/explorer-header gap-2"
            class="flex-1"
            headerRef={setTitleRef}
            scrollRef={setScrollableContainerRef}
            headerActions={
              <>
                <div
                  class={clsx(
                    "media-mouse:group-hover/explorer-header:opacity-0",
                    (menuOpened() || createMenuOpened()) && "opacity-0"
                  )}
                >
                  <ExplorerSyncStatusIndicator
                    channel={
                      hasVisiblePublishing() && publishing.channel() !== "published"
                        ? publishing.getChannelName()
                        : undefined
                    }
                    offline={mounted() && content.offline()}
                    syncing={mounted() && content.syncing()}
                  />
                </div>
                <Show when={mounted()}>
                  <div class="flex gap-px md:absolute right-0">
                    <Show when={createOptions().length > 0}>
                      <ExplorerHeaderMenu
                        items={[createOptions()]}
                        icon="i-lucide:plus"
                        label="Add"
                        opened={createMenuOpened()}
                        setOpened={setCreateMenuOpened}
                        opensOnContextMenu={false}
                        locked={menuOpened()}
                      />
                    </Show>
                    <ExplorerHeaderMenu
                      items={headerOptions()}
                      icon="i-lucide:ellipsis-vertical"
                      label="Explorer options"
                      opened={menuOpened()}
                      setOpened={setMenuOpened}
                      locked={createMenuOpened()}
                    />
                  </div>
                </Show>
              </>
            }
          >
            <div ref={setContentContainerRef} class="relative flex flex-1 flex-col" style={{ gap }}>
              <TreeSelection />
              <Show when={!loading()} fallback={<TreeSkeleton itemHeight={itemHeight} />}>
                <ExplorerLazyItems container={scrollableContainerRef()}>
                  <For each={collectionIDs()}>
                    {(collectionID) => {
                      const collection = () => content.collections.get({ collectionID });
                      const collectionOverlay = () => {
                        return (
                          publishing.getCollectionOverlay(collectionID) ??
                          publishing.getPendingCollectionOverlay(collectionID)
                        );
                      };

                      return (
                        <Show
                          when={collection()}
                          fallback={
                            <Show when={collectionOverlay()}>
                              {(overlay) => <OverlayCollection collection={overlay()} topLevel />}
                            </Show>
                          }
                        >
                          {(workingCollection) => (
                            <DropdownArea {...EXPLORER_GESTURE_PROPS}>
                              <ExplorerCollection collection={workingCollection()} topLevel />
                            </DropdownArea>
                          )}
                        </Show>
                      );
                    }}
                  </For>
                  <For each={entryIDs()}>
                    {(entryID) => {
                      const entry = () => content.entries.get({ entryID });
                      const entryOverlay = () => {
                        return (
                          publishing.getEntryOverlay(entryID) ??
                          publishing.getPendingEntryOverlay(entryID)
                        );
                      };

                      return (
                        <ExplorerLazyItem id={entryID} label={(entry() ?? entryOverlay())?.name}>
                          <Show
                            when={entry()}
                            fallback={
                              <Show when={entryOverlay()}>
                                {(overlay) => <OverlayEntry entry={overlay()} topLevel />}
                              </Show>
                            }
                          >
                            {(workingEntry) => (
                              <DropdownArea {...EXPLORER_GESTURE_PROPS}>
                                <ExplorerEntry entry={workingEntry()} topLevel />
                              </DropdownArea>
                            )}
                          </Show>
                        </ExplorerLazyItem>
                      );
                    }}
                  </For>
                </ExplorerLazyItems>
                <Show
                  when={
                    !collectionIDs().length &&
                    !entries().length &&
                    !entryOverlays().length &&
                    !pendingEntryOverlays().length
                  }
                >
                  <Show when={currentWorkspace()?.guest && !createOptions().length}>
                    <div class="px-2 py-1.5 text-sm text-base-400">
                      No collections are shared with you yet
                    </div>
                  </Show>
                  <div>
                    <For each={createOptions()}>
                      {(option) => (
                        <Button
                          onClick={option.onClick}
                          class="flex justify-start items-center w-full group/button gap-1 pl-0.75 py-0.75 text-row"
                          variant="ghost"
                          size="medium"
                        >
                          <div class="flex h-6 w-6 items-center justify-center">
                            <div class={clsx(option.icon, "h-5 w-5 text-base-400")} />
                          </div>
                          <span class="text-left min-w-0 flex-1 truncate">{option.label}</span>
                          <Show when={option.shortcut}>
                            {(shortcut) => (
                              <Shortcut
                                class="opacity-0 media-mouse:group-hover/button:opacity-50 font-mono text-[90%]"
                                shortcut={shortcut()}
                              />
                            )}
                          </Show>
                        </Button>
                      )}
                    </For>
                  </div>
                </Show>
              </Show>
              <div ref={setDropRef} class="flex-1">
                <Show when={isDraggedOver()}>
                  <div class="top-0 left-0 -z-10 rounded-lg absolute h-full w-full opacity-10 dark:opacity-20 bg-gradient-to-tr" />
                </Show>
              </div>
            </div>
          </PanelLayout>
          <Show when={marquee.boxSelection().active}>
            <Portal>
              <div
                class="pointer-events-none fixed z-60 rounded-lg bg-gradient-to-tr opacity-10 dark:opacity-20"
                style={{
                  top: `${Math.min(marquee.boxSelection().y, marquee.boxSelection().currentY)}px`,
                  left: `${Math.min(marquee.boxSelection().x, marquee.boxSelection().currentX)}px`,
                  width: `${marquee.boxSelection().width}px`,
                  height: `${marquee.boxSelection().height}px`
                }}
              />
            </Portal>
          </Show>
        </div>
      </TreeRoot>
    </DropdownArea>
  );
};

const ExplorerPanel = () => (
  <ExplorerProvider>
    <PublishingActionsProvider>
      <SchemaActionsProvider>
        <Explorer />
      </SchemaActionsProvider>
    </PublishingActionsProvider>
  </ExplorerProvider>
);

export { ExplorerPanel };
