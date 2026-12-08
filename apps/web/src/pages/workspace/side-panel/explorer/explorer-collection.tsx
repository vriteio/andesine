import {
  type Card,
  DropdownArea,
  DropdownMenu,
  IconButton,
  Spinner,
  Tooltip
} from "@andesine/components";
import { TreeItem, TreeLevel } from "@andesine/components/tree";
import clsx from "clsx";
import { type Component, type ComponentProps, createMemo, Show } from "solid-js";
import { ExplorerEntry } from "./explorer-entry";
import { MAX_CONTENT_NAME_LENGTH, normalizeCollectionName } from "#web/lib/validation";
import { useExplorerCollection, type ExplorerCollectionProps } from "./use-explorer-collection";
import { EXPLORER_GESTURE_PROPS } from "./explorer-dnd";
import { usePublishing } from "#web/context/publishing";
import { useParams } from "@solidjs/router";
import { useExtensionPageHighlight } from "#web/lib/navigation/extension-page-highlight";
import { ExplorerSchemaMigrationIndicator } from "./explorer-schema-migration";
import { OverlayCollection } from "./overlay-collection";
import { OverlayEntry } from "./overlay-entry";

const ExplorerCollection: Component<ExplorerCollectionProps> = (props) => {
  const publishing = usePublishing();
  const params = useParams<{ slug?: string }>();
  const pageHighlight = useExtensionPageHighlight();
  const {
    BoundaryDropTarget,
    closestEdge,
    content,
    dropdownOptions,
    isDraggedOver,
    isExpanded,
    isExpandedEmpty,
    isSelected,
    menuOpened,
    renderBottomDropLineAfterSubtree,
    selection,
    setElementRef,
    setIsChildOrderDraggedOver,
    setMenuOpened,
    setSubtreeRef,
    toggleExpanded,
    treeMap,
    swipe
  } = useExplorerCollection(props);
  const reverting = () => publishing.isCollectionReverting(props.collection.id);
  const publishingEnabledRoot = createMemo(() => {
    return content.isCollectionPublishingRoot(props.collection.id);
  });
  // Counts include publishing roots below, which a collection without publishing doesn't show.
  const publishingEnabled = createMemo(() => {
    return content.isCollectionPublishingEnabled(props.collection.id);
  });
  const schema = createMemo(() => content.schemas.get(props.collection.id));
  // Without a slug, e.g. on extension pages, nothing is open; collections may have no schema.
  const schemaOpened = () => Boolean(params.slug) && params.slug === schema()?.id;
  const highlighted = () => schemaOpened() || props.collection.id === pageHighlight();
  const collectionEditorOpened = () => props.collection.id === params.slug || highlighted();
  const schemaMigration = () => content.getSchemaMigration(props.collection.id);
  const restricted = createMemo(() => {
    return content.collections.isRestricted({ collectionID: props.collection.id });
  });
  const restrictionRoot = createMemo(() => {
    return content.collections.isRestrictionRoot({ collectionID: props.collection.id });
  });
  const unpublishedCount = () => {
    return publishing.getCollectionUnpublishedCount(props.collection.id);
  };
  const hasUnpublishedStructure = () => {
    return publishing.hasCollectionUnpublishedChanges(props.collection.id);
  };
  const publishingLabel = () => {
    const count = unpublishedCount();
    const defaultChannel = publishing.channel() === "published";
    const channelName = publishing.getChannelName();

    if (publishing.statusLoading()) {
      return defaultChannel ? "Loading publishing status" : `Loading ${channelName} status`;
    }

    if (publishing.statusError()) {
      return defaultChannel ? "Publishing status unavailable" : `${channelName} status unavailable`;
    }

    if (count === 0 && !hasUnpublishedStructure()) {
      if (publishingEnabledRoot()) return "Publishing enabled";

      return defaultChannel ? "Published" : `Published to ${channelName}`;
    }

    if (count === 0) {
      if (publishing.isCollectionNeverPublished(props.collection.id)) {
        return defaultChannel ? "Not published" : `Not published in ${channelName}`;
      }

      return defaultChannel
        ? "Pending structure changes"
        : `Pending structure changes in ${channelName}`;
    }

    const label = `Pending changes: ${count} ${count === 1 ? "entry" : "entries"}${
      hasUnpublishedStructure() ? " and collection structure" : ""
    }`;

    return defaultChannel ? label : `${label} in ${channelName}`;
  };
  return (
    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
      <div class="relative">
        <Show when={isDraggedOver() && isExpandedEmpty() && !isSelected(props.collection.id)}>
          <div
            class={clsx(
              "absolute inset-0 -z-10 rounded-r-lg opacity-10 from-secondary via-primary to-transparent bg-gradient-to-r",
              props.topLevel && "rounded-l-lg"
            )}
          />
        </Show>
        <div class="flex relative min-h-7.5">
          <Show when={swipe.swiping()}>
            <div class="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-gray-50 to-transparent">
              <div
                class={clsx(
                  "absolute inset-y-0 right-full w-screen bg-gray-50",
                  !props.topLevel && "border-r border-gray-300"
                )}
              />
            </div>
          </Show>
          <div
            {...swipe.gestureProps}
            class={clsx(
              "flex relative w-full touch-pan-y",
              !swipe.swiping() && "transition-transform"
            )}
            data-explorer-item
            style={{ transform: `translateX(-${swipe.offset()}px)` }}
          >
            <TreeItem
              class="!overflow-visible text-row"
              id={props.collection.id}
              label={props.collection.name}
              topLevel={props.topLevel}
              highlighted={(isDraggedOver() && !isExpandedEmpty()) || highlighted()}
              selectable
              ref={setElementRef}
              dataAttributes={{ collection: props.collection.id }}
              onClick={() => {
                toggleExpanded(props.collection.id);
              }}
              onRename={(name) => {
                if (reverting() || content.readOnly(props.collection.id)) return;

                const normalizedName = normalizeCollectionName(name);

                if (!normalizedName) return;

                content.collections.update({
                  collectionID: props.collection.id,
                  updates: { name: normalizedName }
                });
              }}
              validateName={(name) => {
                return content.validateName({
                  id: props.collection.id,
                  parentID: props.collection.ancestors.at(-1),
                  kind: "collection",
                  name
                });
              }}
              labelMaxLength={MAX_CONTENT_NAME_LENGTH}
              icon={
                <div class="relative flex h-full w-full justify-center items-center">
                  <div
                    data-element="collection-icon"
                    class={clsx(
                      "h-5 w-5 text-gray-400 transition-transform",
                      (isSelected(props.collection.id) || isDraggedOver() || highlighted()) &&
                        "bg-gradient-to-tr",
                      isExpanded(props.collection.id)
                        ? "i-material-symbols:folder-open-rounded"
                        : "i-material-symbols:folder-rounded"
                    )}
                  />
                  <Show
                    when={
                      publishingEnabled() &&
                      (publishingEnabledRoot() ||
                        publishing.statusError() ||
                        unpublishedCount() > 0 ||
                        hasUnpublishedStructure())
                    }
                  >
                    <Tooltip
                      content={publishingLabel()}
                      placement="right"
                      wrapperClass="absolute -top-0.5 -left-0.5 h-3 w-3"
                      fixed
                    >
                      <div
                        class={clsx(
                          "flex h-3 w-3 items-center justify-center rounded-lg bg-gray-100/80"
                        )}
                      >
                        <div
                          class={clsx(
                            "flex justify-center items-center h-2.5 w-2.5 i-lucide:radio",
                            publishing.statusError() && "text-red-500",
                            !publishing.statusError() &&
                              (unpublishedCount() > 0 || hasUnpublishedStructure()) &&
                              (publishing.isCollectionNeverPublished(props.collection.id)
                                ? "text-gray-500"
                                : "text-amber-500")
                          )}
                        />
                      </div>
                    </Tooltip>
                  </Show>
                  <Show when={restricted()}>
                    <Tooltip
                      content={restrictionRoot() ? "Restricted access" : "Restricted by parent"}
                      placement="right"
                      wrapperClass="absolute h-3 w-3 bg-gray-100/80 rounded-full -bottom-0.5 -right-0.5"
                      fixed
                    >
                      <div class="flex h-3 w-3 items-center justify-center rounded-full">
                        <div class="i-material-symbols:lock h-2 w-2 text-gray-500" />
                      </div>
                    </Tooltip>
                  </Show>
                  <Show when={schema()}>
                    {(currentSchema) => (
                      <Tooltip
                        content={
                          currentSchema().hasUnappliedChanges
                            ? "Schema enabled with unapplied changes"
                            : "Schema enabled"
                        }
                        placement="right"
                        wrapperClass="absolute h-3 w-3 bg-gray-100/80 rounded-full -bottom-0.5 -left-0.5"
                        fixed
                      >
                        <div class="flex h-3 w-3 items-center justify-center rounded-full">
                          <div
                            class={clsx(
                              "i-tabler:pyramid h-2.5 w-2.5 text-gray-500",
                              currentSchema().hasUnappliedChanges && "text-amber-500"
                            )}
                          />
                        </div>
                      </Tooltip>
                    )}
                  </Show>
                </div>
              }
              actions={
                <Show
                  when={!reverting()}
                  fallback={
                    <div class="flex h-7 w-7 items-center justify-center">
                      <Spinner class="h-4 w-4" color="primary" />
                    </div>
                  }
                >
                  <DropdownMenu
                    title={props.collection.name}
                    cardProps={
                      {
                        "class": "w-52",
                        "data-tree-interaction": ""
                      } as Partial<ComponentProps<typeof Card>>
                    }
                    opened={menuOpened()}
                    mobileSheetDragFromContent={false}
                    portal={false}
                    setOpened={setMenuOpened}
                    onClick={(event) => event.stopPropagation()}
                    trigger={() => (
                      <Show
                        when={selection().length <= 1}
                        fallback={
                          <div
                            class={clsx(
                              "shrink-0",
                              schemaMigration() ? "w-20" : collectionEditorOpened() && "w-7"
                            )}
                          />
                        }
                      >
                        <div
                          class={clsx(
                            "shrink-0",
                            schemaMigration() && "flex w-20 justify-end",
                            swipe.swiping() && "flex",
                            !swipe.swiping() &&
                              (collectionEditorOpened() || schemaMigration()
                                ? !menuOpened() &&
                                  "opacity-20 media-mouse:opacity-0 media-mouse:group-hover:opacity-100"
                                : !menuOpened() &&
                                  "opacity-20 media-mouse:hidden media-mouse:group-hover:flex media-mouse:group-hover:opacity-100"),
                            !swipe.swiping() && "transition-transform"
                          )}
                          style={{
                            opacity: swipe.swiping()
                              ? `${0.2 + swipe.progress() * 0.8}`
                              : undefined,
                            transform: `translateX(${swipe.offset()}px)`
                          }}
                        >
                          <IconButton
                            data-collection-menu-trigger
                            icon="i-lucide:ellipsis-vertical"
                            class="h-7 w-7"
                            iconProps={{ class: "h-4.5 w-4.5" }}
                            variant="ghost"
                          />
                        </div>
                      </Show>
                    )}
                    items={dropdownOptions()}
                  />
                  <Show when={!menuOpened() ? schemaMigration() : null} keyed>
                    {(migration) => (
                      <div
                        class={clsx(
                          "absolute right-0 top-0.25 hidden h-7 items-center justify-center media-mouse:flex",
                          selection().length <= 1 && "media-mouse:group-hover:hidden"
                        )}
                      >
                        <ExplorerSchemaMigrationIndicator migration={migration} />
                      </div>
                    )}
                  </Show>
                  <Show when={!schemaMigration() && collectionEditorOpened() && !menuOpened()}>
                    <div
                      class={clsx(
                        "hidden media-mouse:flex justify-center items-center h-7 w-7 absolute right-0 top-0.25",
                        selection().length <= 1 && "media-mouse:group-hover:hidden"
                      )}
                    >
                      <div class="i-lucide:pencil bg-gradient-to-tr h-3.5 w-3.5 from-secondary via-primary to-secondary" />
                    </div>
                  </Show>
                </Show>
              }
            />
          </div>
          <Show when={closestEdge() && !renderBottomDropLineAfterSubtree()}>
            <div
              class={clsx(
                "flex bg-gradient-to-tr h-2.5px w-full absolute items-center justify-center rounded-full pointer-events-none shadow-[0_0_8px_0] shadow-tertiary z-10",
                closestEdge() === "top" ? "-top-[1.25px]" : "-bottom-[1.25px]"
              )}
            >
              <div class="h-2.25 w-2.25 bg-gradient-to-tr rounded-full -left-1 flex justify-center items-center absolute">
                <div class="h-1 w-1 bg-gray-100 rounded-full" />
              </div>
            </div>
          </Show>
        </div>
        <div ref={setSubtreeRef}>
          <TreeLevel
            levelID={props.collection.id}
            tree={treeMap}
            emptyMessage="Collection empty"
            highlighted={isDraggedOver()}
            highlightBackground={!isExpandedEmpty()}
            renderCollectionBoundary={() => <BoundaryDropTarget type="collection" />}
            renderEntryBoundary={() => <BoundaryDropTarget type="entry" />}
            renderLevel={(id) => {
              const collection = () => content.collections.get({ collectionID: id });
              const collectionOverlay = () => {
                return (
                  publishing.getCollectionOverlay(id) ?? publishing.getPendingCollectionOverlay(id)
                );
              };

              return (
                <Show
                  when={collection()}
                  fallback={
                    <Show when={collectionOverlay()}>
                      {(overlay) => <OverlayCollection collection={overlay()} />}
                    </Show>
                  }
                >
                  {(workingCollection) => (
                    <ExplorerCollection
                      collection={workingCollection()}
                      onParentDragHighlightChange={setIsChildOrderDraggedOver}
                    />
                  )}
                </Show>
              );
            }}
            renderItem={(entryID) => {
              const entry = () => content.entries.get({ entryID });
              const entryOverlay = () => {
                return (
                  publishing.getEntryOverlay(entryID) ?? publishing.getPendingEntryOverlay(entryID)
                );
              };

              return (
                <Show
                  when={entry()}
                  fallback={
                    <Show when={entryOverlay()}>
                      {(overlay) => <OverlayEntry entry={overlay()} />}
                    </Show>
                  }
                >
                  {(workingEntry) => (
                    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
                      <ExplorerEntry
                        entry={workingEntry()}
                        onParentDragHighlightChange={setIsChildOrderDraggedOver}
                      />
                    </DropdownArea>
                  )}
                </Show>
              );
            }}
          />
        </div>
        <Show when={renderBottomDropLineAfterSubtree()}>
          <div class="relative h-0">
            <div class="flex bg-gradient-to-tr h-2.5px w-full absolute top-[-1.25px] items-center justify-center rounded-full pointer-events-none shadow-[0_0_8px_0] shadow-tertiary z-10">
              <div class="h-2.25 w-2.25 bg-gradient-to-tr rounded-full -left-1 flex justify-center items-center absolute">
                <div class="h-1 w-1 bg-gray-50 md:bg-gray-100 rounded-full" />
              </div>
            </div>
          </div>
        </Show>
      </div>
    </DropdownArea>
  );
};

export { ExplorerCollection };
