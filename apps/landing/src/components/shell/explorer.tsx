import { checkSession, signedIn } from "./auth";
import {
  type DraftItems,
  createSeed,
  type DraftWorkspace,
  getDraftHref,
  onDraftsChange,
  readWorkspace,
  MAX_NAME_LENGTH,
  renameCollection,
  renameDraft,
  validateName
} from "./drafts";
import {
  createExplorerItemDnD,
  createSubtreeDnD,
  type DragData,
  type DropItem,
  monitorExplorerDrops
} from "./explorer-dnd";
import {
  type EntryNode,
  getCollectionMenu,
  getEntryMenu,
  getSelectionMenu,
  type MenuActions,
  useMenuActions
} from "./explorer-menus";
import { ExplorerKeyboard } from "./explorer-keyboard";
import { HeaderMenu, ItemMenu } from "./explorer-parts";
import {
  EXPLORER_GESTURE_PROPS,
  ExplorerDropHighlight,
  ExplorerIconBadge,
  ExplorerItemIcon,
  ExplorerItemRow,
  ExplorerOpenedIndicator,
  useExplorerItemSwipe
} from "@andesine/web/landing";
import {
  buildTree,
  type CollectionNode,
  getCollectionNode,
  getEntryNode,
  getInitialExpanded,
  getParentIDs,
  pathOf,
  revealedItem,
  setRevealedItem
} from "./explorer-tree";
import { DropdownArea, type MenuItem } from "@andesine/components";
import { PanelLayout } from "@andesine/components/fragments";
import {
  TREE_ROOT_ID,
  TreeItem,
  TreeLevel,
  type TreeMap,
  TreeProvider,
  TreeRoot,
  TreeSelection,
  useTree,
  useTreeMarquee
} from "@andesine/components/tree";
import { navigate } from "astro:transitions/client";
import {
  type Accessor,
  type Component,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type ParentComponent,
  Show,
  untrack,
  useContext
} from "solid-js";
import { Portal } from "solid-js/web";

interface ExplorerItemProps {
  id: string;
  topLevel?: boolean;
}

interface ExplorerPanelProps {
  scrollRef(element: HTMLElement): void;
}

interface ExplorerProps {
  current: string;
}

interface ExplorerState {
  tree: Accessor<TreeMap>;
  current: Accessor<string>;
  getEntry(id: string): EntryNode;
  getCollection(id: string): CollectionNode;
  /** The drafts and local collections with the tree IDs; `null` if some items aren't local. */
  getDraftItems(ids: string[]): DraftItems | null;
}

type ItemDnD = ReturnType<typeof createExplorerItemDnD>;

// The item handles clicks, to navigate or, with a modifier key, to select.
const preventLink = (event: MouseEvent): void => event.preventDefault();
const ExplorerContext = createContext<ExplorerState>();
// Several selected items drag and delete together, when the item is one of them.
const useItemSelection = (id: string, actions: MenuActions) => {
  const [{ isSelected, selection }] = useTree();
  const explorer = useContext(ExplorerContext)!;
  const ids = (): string[] => (isSelected(id) && selection().length > 1 ? selection() : [id]);

  return {
    several: () => selection().length > 1,
    dragData: (type: DragData["type"], label: string): DragData | null => {
      const items = explorer.getDraftItems(ids());
      const count = ids().length;

      return items && { type, label: count > 1 ? `${count} items` : label, ...items };
    },
    menu: (single: MenuItem[][]): MenuItem[][] => {
      const count = ids().length;

      return count > 1 ? getSelectionMenu(count, explorer.getDraftItems(ids()), actions) : single;
    }
  };
};
// As `explorer-entry.tsx` in the app, with its shared item parts.
const ExplorerEntry: Component<ExplorerItemProps> = (props) => {
  const [{ isRenaming, isSelected }] = useTree();
  const explorer = useContext(ExplorerContext)!;
  const actions = useMenuActions(props.id);
  const selection = useItemSelection(props.id, actions);
  const [menuOpened, setMenuOpened] = createSignal(false);
  const [dnd, setDnD] = createSignal<ItemDnD>();
  const swipe = useExplorerItemSwipe({
    enabled: () => !entry().outside,
    onOpen: () => setMenuOpened(true)
  });
  let element!: HTMLElement;

  const entry = (): EntryNode => explorer.getEntry(props.id);
  const opened = (): boolean => {
    return (entry().draft ? entry().href : pathOf(entry().href)) === explorer.current();
  };
  const dragData = (): DragData | null => {
    if (isRenaming(props.id) || menuOpened() || swipe.swiping()) return null;

    return selection.dragData("entry", entry().label);
  };
  const menu = (): MenuItem[][] => selection.menu(getEntryMenu(entry(), actions));
  const dropData = (): DropItem | null => {
    const draft = entry().draft;

    return draft ? { id: draft.id, parentID: draft.collectionID } : null;
  };

  onMount(() => setDnD(createExplorerItemDnD({ element, drag: dragData, drop: dropData })));

  return (
    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
      <ExplorerItemRow
        kind="entry"
        swipe={swipe}
        topLevel={props.topLevel}
        dropEdge={dnd()?.edge()}
      >
        <TreeItem
          class="!overflow-visible text-row"
          id={props.id}
          label={entry().label}
          topLevel={props.topLevel}
          selectable
          ref={(current) => (element = current)}
          keyboardMenu={entry().outside ? undefined : menu().flat()}
          onOpenMenu={() => setMenuOpened(true)}
          renderLabel={(label) => (
            <a
              href={entry().href}
              tabIndex={-1}
              draggable={false}
              class="flex min-w-0 flex-1"
              onClick={preventLink}
            >
              {label}
            </a>
          )}
          onClick={() => {
            if (entry().outside) location.assign(entry().href);
            else void navigate(entry().href);
          }}
          labelMaxLength={MAX_NAME_LENGTH}
          validateName={validateName}
          onRename={(name) => {
            const draft = entry().draft;

            if (draft && name.trim()) renameDraft(draft.id, name.trim());
          }}
          icon={
            <ExplorerItemIcon
              icon={entry().icon ?? "i-lucide:file-text"}
              highlighted={isSelected(props.id)}
            />
          }
          actions={
            <>
              <Show
                when={!entry().outside}
                fallback={
                  <div class="flex h-7 w-7 shrink-0 items-center justify-center opacity-0 group-hover:opacity-100">
                    <div class="i-lucide:arrow-up-right h-4 w-4 text-base-400" />
                  </div>
                }
              >
                <ItemMenu
                  title={entry().label}
                  items={menu()}
                  pinned={opened()}
                  hidden={selection.several()}
                  menuOpened={menuOpened()}
                  swipe={swipe}
                  setMenuOpened={setMenuOpened}
                />
              </Show>
              <Show when={opened() && !menuOpened()}>
                <ExplorerOpenedIndicator
                  icon={entry().draft ? "i-lucide:pencil" : "i-lucide:eye"}
                  hideOnHover={!selection.several()}
                />
              </Show>
            </>
          }
        />
      </ExplorerItemRow>
    </DropdownArea>
  );
};
// As `explorer-collection.tsx` in the app, with its shared item parts.
const ExplorerCollection: Component<ExplorerItemProps> = (props) => {
  const [{ isExpanded, isRenaming, isSelected }, { setExpanded, toggleExpanded }] = useTree();
  const explorer = useContext(ExplorerContext)!;
  const actions = useMenuActions(props.id);
  const selection = useItemSelection(props.id, actions);
  const [menuOpened, setMenuOpened] = createSignal(false);
  const [dnd, setDnD] = createSignal<ItemDnD>();
  const [subtreeDnD, setSubtreeDnD] = createSignal<Accessor<boolean>>();
  const swipe = useExplorerItemSwipe({ onOpen: () => setMenuOpened(true) });
  let element!: HTMLElement;
  let subtree!: HTMLDivElement;

  const collection = (): CollectionNode => explorer.getCollection(props.id);
  const local = (): CollectionNode["local"] => collection().local;
  const draggedOver = (): boolean => Boolean(dnd()?.draggedOver() || subtreeDnD()?.());
  const isExpandedEmpty = (): boolean => {
    const level = explorer.tree()[props.id];

    return isExpanded(props.id) && !level?.levels.length && !level?.items.length;
  };
  const dragData = (): DragData | null => {
    if (isRenaming(props.id) || menuOpened() || swipe.swiping()) return null;

    return selection.dragData("collection", collection().label);
  };
  const menu = (): MenuItem[][] => {
    return selection.menu(getCollectionMenu(local() ? props.id : null, actions));
  };
  const dropData = (): DropItem | null => {
    return local() ? { id: props.id, parentID: local()!.parentID } : null;
  };

  onMount(() => {
    setDnD(
      createExplorerItemDnD({
        element,
        drag: dragData,
        drop: dropData,
        expand: () => setExpanded((expanded) => [...expanded, props.id])
      })
    );
    if (local()) setSubtreeDnD(() => createSubtreeDnD(subtree, props.id));
  });

  return (
    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
      <div class="relative">
        <Show when={draggedOver() && isExpandedEmpty() && !isSelected(props.id)}>
          <ExplorerDropHighlight topLevel={props.topLevel} />
        </Show>
        <ExplorerItemRow
          kind="collection"
          swipe={swipe}
          topLevel={props.topLevel}
          dropEdge={dnd()?.edge()}
        >
          <TreeItem
            class="!overflow-visible text-row"
            id={props.id}
            label={collection().label}
            topLevel={props.topLevel}
            highlighted={draggedOver() && !isExpandedEmpty()}
            selectable
            ref={(current) => (element = current)}
            keyboardMenu={menu().flat()}
            onOpenMenu={() => setMenuOpened(true)}
            onClick={() => toggleExpanded(props.id)}
            labelMaxLength={MAX_NAME_LENGTH}
            validateName={validateName}
            onRename={(name) => {
              if (local() && name.trim()) renameCollection(props.id, name.trim());
            }}
            icon={
              <ExplorerItemIcon
                icon={
                  isExpanded(props.id)
                    ? "i-material-symbols:folder-open-rounded"
                    : "i-material-symbols:folder-rounded"
                }
                highlighted={isSelected(props.id) || draggedOver()}
              >
                <Show when={!local()}>
                  <ExplorerIconBadge
                    label="View only"
                    position="bottom-right"
                    icon="i-material-symbols:lock h-2 w-2 text-base-500"
                  />
                </Show>
              </ExplorerItemIcon>
            }
            actions={
              <ItemMenu
                title={collection().label}
                items={menu()}
                hidden={selection.several()}
                menuOpened={menuOpened()}
                swipe={swipe}
                setMenuOpened={setMenuOpened}
              />
            }
          />
        </ExplorerItemRow>
        <div ref={subtree}>
          <TreeLevel
            levelID={props.id}
            tree={explorer.tree}
            emptyMessage="Collection empty"
            highlighted={draggedOver()}
            highlightBackground={!isExpandedEmpty()}
            renderLevel={(id) => <ExplorerCollection id={id} />}
            renderItem={(id) => <ExplorerEntry id={id} />}
          />
        </div>
      </div>
    </DropdownArea>
  );
};
// The panel, with the root's drop area and a marquee selection of either drafts or site pages.
const ExplorerPanel: ParentComponent<ExplorerPanelProps> = (props) => {
  const explorer = useContext(ExplorerContext)!;
  const [{ selection }, { setExactSelection, setExpanded, setRenaming }] = useTree();
  const marquee = useTreeMarquee(
    () => scroller ?? null,
    () => content,
    (id) => (explorer.getDraftItems([id]) ? "drafts" : "pages")
  );
  let scroller: HTMLElement | undefined;
  let content!: HTMLDivElement;

  const revealItem = (): void => {
    const target = revealedItem();

    // Only the visible explorer does it: the side panel's or the mobile sheet's.
    if (!target || !scroller?.getClientRects().length) return;

    const { id, rename } = target;

    setRevealedItem(undefined);
    setExpanded((expanded) => [
      ...new Set([...expanded, ...getParentIDs(explorer.tree(), id), id])
    ]);
    setExactSelection([id]);
    if (rename) setRenaming(id);

    content.querySelector(`[data-tree-item="${id}"]`)?.scrollIntoView({ block: "center" });
  };

  createEffect(() => {
    // The rows render after this effect.
    if (revealedItem()) requestAnimationFrame(revealItem);
  });
  // Items deleted elsewhere, e.g. in another tab, leave the selection.
  createEffect(() => {
    const ids = Object.values(explorer.tree()).flatMap(({ levels, items }) => [
      ...levels,
      ...items
    ]);
    const selected = untrack(selection);
    const kept = selected.filter((id) => ids.includes(id));

    if (kept.length < selected.length) setExactSelection(kept);
  });
  onMount(() => createSubtreeDnD(content, null));

  // As the app, a right-click outside the items opens the header's menu.
  return (
    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
      <nav
        aria-label="Explorer"
        data-tree-marquee
        class="flex min-h-0 w-full flex-1 select-none flex-col items-start justify-center"
        onPointerDown={marquee.onPointerDown}
      >
        <PanelLayout
          title="Explorer"
          titleClass="flex-1"
          headerClass="group/explorer-header gap-2"
          class="flex-1"
          contentClass="overscroll-y-none"
          scrollRef={(element) => {
            scroller = element;
            props.scrollRef(element);
          }}
          headerActions={<HeaderMenu draft={explorer.current().startsWith("/try/")} />}
        >
          <div ref={content} class="relative isolate flex min-h-full flex-1 flex-col">
            <TreeSelection />
            {props.children}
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
      </nav>
    </DropdownArea>
  );
};
// As the app's explorer panel, `side-panel/explorer/index.tsx`, on the drafts and site pages.
const Explorer: Component<ExplorerProps> = (props) => {
  // Prerendered with the starter drafts most visitors have, so the stored ones don't push the pages down.
  const [workspace, setWorkspace] = createSignal<DraftWorkspace>(createSeed());
  const [current, setCurrent] = createSignal(props.current);
  const [initialExpanded, setInitialExpanded] = createSignal(
    getInitialExpanded(buildTree(workspace()))
  );

  let scroller: HTMLElement | undefined;
  let scrollTop = 0;

  // Signed-in users write in the app, so the drafts demo hides.
  const drafts = (): DraftWorkspace => {
    return signedIn() ? { collections: [], entries: [] } : workspace();
  };

  const tree = createMemo((): TreeMap => buildTree(drafts()));
  const getEntry = (id: string): EntryNode => getEntryNode(drafts(), id);
  const getCollection = (id: string): CollectionNode => getCollectionNode(drafts(), id);
  const getDraftItems = (ids: string[]): DraftItems | null => {
    const { collections, entries } = drafts();
    const entryIDs = entries.filter((entry) => ids.includes(getDraftHref(entry.id)));
    const collectionIDs = collections.filter((collection) => ids.includes(collection.id));
    const local = entryIDs.length + collectionIDs.length === ids.length;

    return local
      ? { entryIDs: entryIDs.map(({ id }) => id), collectionIDs: collectionIDs.map(({ id }) => id) }
      : null;
  };

  // From the URL, as the panel stays across page swaps.
  const update = (): void => {
    const onDraftPage = location.pathname === "/try/";

    setWorkspace(readWorkspace());
    setCurrent(onDraftPage ? `/try/${location.search}` : location.pathname);
  };

  onMount(() => {
    // Page swaps move the panel, which resets its scroll.
    const saveScroll = (): void => {
      scrollTop = scroller?.scrollTop ?? 0;
    };
    const afterSwap = (): void => {
      update();
      scroller?.scrollTo({ top: scrollTop });
    };

    void checkSession();
    update();
    setInitialExpanded(getInitialExpanded(tree()));
    document.addEventListener("astro:before-swap", saveScroll);
    document.addEventListener("astro:after-swap", afterSwap);
    onCleanup(() => {
      document.removeEventListener("astro:before-swap", saveScroll);
      document.removeEventListener("astro:after-swap", afterSwap);
    });
    onCleanup(onDraftsChange(update));
    onCleanup(monitorExplorerDrops());
  });

  return (
    <ExplorerContext.Provider value={{ tree, current, getEntry, getCollection, getDraftItems }}>
      <TreeProvider tree={tree} initialExpanded={initialExpanded}>
        <TreeRoot>
          <ExplorerPanel scrollRef={(element) => (scroller = element)}>
            <ExplorerKeyboard tree={tree} isLocal={(id) => Boolean(getCollection(id).local)}>
              <TreeLevel
                levelID={TREE_ROOT_ID}
                tree={tree}
                renderLevel={(id) => <ExplorerCollection id={id} topLevel />}
                renderItem={(id) => <ExplorerEntry id={id} topLevel />}
              />
            </ExplorerKeyboard>
          </ExplorerPanel>
        </TreeRoot>
      </TreeProvider>
    </ExplorerContext.Provider>
  );
};

export { Explorer };
