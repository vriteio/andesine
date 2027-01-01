import { DropdownArea, Spinner, Tip } from "@andesine/components";
import { TreeItem, TreeLevel } from "@andesine/components/tree";
import {
  ExplorerDropHighlight,
  ExplorerIconBadge,
  ExplorerItemIcon,
  ExplorerItemMenu,
  ExplorerItemRow,
  ExplorerOpenedIndicator
} from "./explorer-item-parts";
import clsx from "clsx";
import { type Component, createMemo, Show } from "solid-js";
import { ExplorerEntry } from "./explorer-entry";
import { type CollectionTip, useAssistant } from "#web/context/assistant";
import { useLayout } from "#web/context/layout";
import { MAX_CONTENT_NAME_LENGTH, normalizeCollectionName } from "#web/lib/validation";
import { useExplorerCollection, type ExplorerCollectionProps } from "./use-explorer-collection";
import { EXPLORER_GESTURE_PROPS } from "./explorer-dnd";
import { usePublishing } from "#web/context/publishing";
import { useNavigate, useParams } from "@solidjs/router";
import { useExtensionPageHighlight } from "#web/lib/navigation/extension-page-highlight";
import { ExplorerSchemaMigrationIndicator } from "./explorer-schema-migration";
import { ExplorerLazyItem } from "./explorer-lazy-item";
import { OverlayCollection } from "./overlay-collection";
import { OverlayEntry } from "./overlay-entry";
import { useExplorerTrash } from "./trash-context";
import { TrashDeleteDialog, TrashNode } from "./trash-items";

interface TipDetails {
  title: string;
  icon: string;
  text: string;
  label: string;
  actionIcon: string;
}
interface BuiltInDetails {
  icon: string;
  label: string;
}

const TIPS: Record<CollectionTip["step"], TipDetails> = {
  edit_schema: {
    title: "Schemas",
    icon: "i-tabler:pyramid",
    text: "Give the entries of this collection the same fields, such as an author, a date or a cover.",
    label: "Open the collection menu",
    actionIcon: "i-lucide:ellipsis-vertical"
  },
  create_site: {
    title: "Docs site",
    icon: "i-lucide:globe",
    text: "Turn this collection into a hosted docs site with Andesine Pages. Readers see only what you publish.",
    label: "Set up the site",
    actionIcon: "i-lucide:arrow-right"
  }
};
const BUILT_INS: Record<string, BuiltInDetails> = {
  ".Agent": { icon: "i-andesine:ande", label: "Built in, agent notes" },
  ".Templates": { icon: "i-lucide:layout-template", label: "Built in, templates" },
  ".Trash": { icon: "i-lucide:trash-2", label: "Built in, trash" }
};

const ExplorerCollection: Component<ExplorerCollectionProps> = (props) => {
  const { closeTip, collectionTip, skipStep, tipStep, trackTip } = useAssistant();
  const { layout } = useLayout();
  const navigate = useNavigate();
  const publishing = usePublishing();
  const params = useParams<{ slug?: string }>();
  const pageHighlight = useExtensionPageHighlight();
  const {
    BoundaryDropTarget,
    canCreate,
    closestEdge,
    content,
    createDropdownOptions,
    createMenuOpened,
    dropdownOptions,
    isDraggedOver,
    isExpanded,
    isExpandedEmpty,
    isSelected,
    menuOpened,
    renderBottomDropLineAfterSubtree,
    selection,
    setCreateMenuOpened,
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
  const menusOpened = () => menuOpened() || createMenuOpened();
  const shownTip = () => {
    const tip = collectionTip();
    const isOffered = tip?.collectionID === props.collection.id && tip.step === tipStep();
    const canShow = Boolean(layout.leftSidePanelWidth) && !menusOpened() && !highlighted();

    return isOffered && canShow ? tip : undefined;
  };
  const tipDetails = () => TIPS[shownTip()?.step ?? "edit_schema"];
  const tipActions = () => {
    const tip = shownTip();

    if (!tip) return [];

    return [
      {
        label: tipDetails().label,
        icon: tipDetails().actionIcon,
        onClick: () => {
          closeTip(tip.step);

          if (tip.path) navigate(tip.path);
          else setMenuOpened(true);
        }
      },
      { label: "Not now", icon: "i-lucide:x", onClick: () => skipStep(tip.step) }
    ];
  };
  const trackShownTip = () => {
    const tip = shownTip();

    if (tip) trackTip(tip.step);
  };
  const closeShownTip = () => {
    const tip = shownTip();

    if (tip) closeTip(tip.step);
  };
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
  const trashState = useExplorerTrash();
  const trash = () => trashState.collectionID() === props.collection.id;
  const builtIn = () => {
    if (!content.collections.isBuiltIn({ collectionID: props.collection.id })) return;

    return BUILT_INS[props.collection.name];
  };
  const publishingBadge = (): boolean => {
    const unpublished = unpublishedCount() > 0 || hasUnpublishedStructure();

    return (
      publishingEnabled() && (publishingEnabledRoot() || publishing.statusError() || unpublished)
    );
  };

  return (
    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
      <div class="relative">
        <Show when={isDraggedOver() && isExpandedEmpty() && !isSelected(props.collection.id)}>
          <ExplorerDropHighlight topLevel={props.topLevel} />
        </Show>
        <Tip
          opened={Boolean(shownTip())}
          title={tipDetails().title}
          icon={tipDetails().icon}
          text={tipDetails().text}
          actions={tipActions()}
          onOpen={trackShownTip}
          onClose={closeShownTip}
          placement="right-start"
        >
          <ExplorerItemRow
            kind="collection"
            swipe={swipe}
            topLevel={props.topLevel}
            dropEdge={renderBottomDropLineAfterSubtree() ? null : closestEdge()}
          >
            <TreeItem
              class={clsx("!overflow-visible text-row", builtIn() && "opacity-65")}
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
                <ExplorerItemIcon
                  icon={
                    isExpanded(props.collection.id)
                      ? "i-material-symbols:folder-open-rounded"
                      : "i-material-symbols:folder-rounded"
                  }
                  highlighted={isSelected(props.collection.id) || isDraggedOver() || highlighted()}
                >
                  <Show when={publishingBadge()}>
                    <ExplorerIconBadge
                      label={publishingLabel()}
                      position="top-left"
                      icon={clsx(
                        "h-2.5 w-2.5 i-lucide:radio",
                        publishing.statusError() && "text-red-500",
                        !publishing.statusError() &&
                          (unpublishedCount() > 0 || hasUnpublishedStructure()) &&
                          (publishing.isCollectionNeverPublished(props.collection.id)
                            ? "text-base-500"
                            : "text-amber-500")
                      )}
                    />
                  </Show>
                  <Show when={builtIn()}>
                    {(details) => (
                      <ExplorerIconBadge
                        label={details().label}
                        position="top-right"
                        icon={clsx("h-2.5 w-2.5 text-base-500", details().icon)}
                      />
                    )}
                  </Show>
                  <Show when={restricted()}>
                    <ExplorerIconBadge
                      label={restrictionRoot() ? "Restricted access" : "Restricted by parent"}
                      position="bottom-right"
                      icon="i-material-symbols:lock h-2 w-2 text-base-500"
                    />
                  </Show>
                  <Show when={schema()}>
                    {(currentSchema) => (
                      <ExplorerIconBadge
                        label={
                          currentSchema().hasUnappliedChanges
                            ? "Schema enabled with unapplied changes"
                            : "Schema enabled"
                        }
                        position="bottom-left"
                        icon={clsx(
                          "i-tabler:pyramid h-2.5 w-2.5 text-base-500",
                          currentSchema().hasUnappliedChanges && "text-amber-500"
                        )}
                      />
                    )}
                  </Show>
                </ExplorerItemIcon>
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
                  <div class="flex shrink-0 gap-px">
                    <Show when={canCreate()}>
                      <ExplorerItemMenu
                        title={props.collection.name}
                        items={createDropdownOptions()}
                        swipe={swipe}
                        menuOpened={createMenuOpened()}
                        setMenuOpened={setCreateMenuOpened}
                        opensOnContextMenu={false}
                        hidden={selection().length > 1}
                        icon="i-lucide:plus"
                        label={`Add to ${props.collection.name}`}
                        locked={menusOpened()}
                      />
                    </Show>
                    <ExplorerItemMenu
                      title={props.collection.name}
                      items={dropdownOptions()}
                      swipe={swipe}
                      menuOpened={menuOpened()}
                      setMenuOpened={setMenuOpened}
                      locked={menusOpened()}
                      pinned={collectionEditorOpened() || Boolean(schemaMigration())}
                      hidden={selection().length > 1}
                      class={
                        schemaMigration()
                          ? "flex w-20 justify-end"
                          : collectionEditorOpened()
                            ? "w-7"
                            : undefined
                      }
                    />
                  </div>
                  <Show when={!menusOpened() ? schemaMigration() : null} keyed>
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
                  <Show when={!schemaMigration() && collectionEditorOpened() && !menusOpened()}>
                    <ExplorerOpenedIndicator
                      icon="i-lucide:pencil"
                      hideOnHover={selection().length <= 1}
                    />
                  </Show>
                </Show>
              }
            />
          </ExplorerItemRow>
        </Tip>
        <div ref={setSubtreeRef}>
          <Show
            when={!trash()}
            fallback={
              <>
                <TreeLevel
                  levelID={props.collection.id}
                  tree={trashState.tree}
                  emptyMessage={trashState.loaded() ? "Trash empty" : "Loading"}
                  renderLevel={(id) => <TrashNode treeID={id} />}
                  renderItem={(id) => <TrashNode treeID={id} />}
                />
                <TrashDeleteDialog />
              </>
            }
          >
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
                    publishing.getCollectionOverlay(id) ??
                    publishing.getPendingCollectionOverlay(id)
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
                  </ExplorerLazyItem>
                );
              }}
            />
          </Show>
        </div>
        <Show when={renderBottomDropLineAfterSubtree()}>
          <div class="relative h-0">
            <div class="flex bg-gradient-to-tr h-2.5px w-full absolute top-[-1.25px] items-center justify-center rounded-full pointer-events-none shadow-[0_0_8px_0] shadow-tertiary z-10">
              <div class="h-2.25 w-2.25 bg-gradient-to-tr rounded-full -left-1 flex justify-center items-center absolute">
                <div class="h-1 w-1 bg-base-50 md:bg-base-100 rounded-full" />
              </div>
            </div>
          </div>
        </Show>
      </div>
    </DropdownArea>
  );
};

export { ExplorerCollection };
