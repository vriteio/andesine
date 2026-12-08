import {
  type DraftWorkspace,
  getDraftHref,
  onDraftsChange,
  readWorkspace,
  renameCollection,
  renameDraft
} from "./drafts";
import {
  createExplorerItemDnD,
  createSubtreeDnD,
  type DragData,
  type DropItem,
  EXPLORER_GESTURE_PROPS,
  monitorExplorerDrops
} from "./explorer-dnd";
import {
  type EntryNode,
  getCollectionMenu,
  getEntryMenu,
  type MenuActions
} from "./explorer-menus";
import { DropLine, HeaderMenu, ItemMenu } from "./explorer-parts";
import { collections, docsLink, type NavigationCollection } from "../../navigation";
import { DropdownArea, Tooltip } from "@andesine/components";
import { PanelLayout } from "@andesine/components/fragments";
import {
  TREE_ROOT_ID,
  TreeItem,
  TreeLevel,
  type TreeMap,
  TreeProvider,
  TreeRoot,
  TreeSelection,
  useTree
} from "@andesine/components/tree";
import { navigate } from "astro:transitions/client";
import {
  type Accessor,
  type Component,
  createContext,
  createSignal,
  onCleanup,
  onMount,
  type ParentComponent,
  Show,
  useContext
} from "solid-js";
import clsx from "clsx";

interface CollectionNode {
  label: string;
  // Local collections can change; the others are view-only.
  local?: { parentID: string | null };
}

interface ExplorerItemProps {
  id: string;
  topLevel?: boolean;
}

interface ExplorerProps {
  current: string;
}

interface ExplorerState {
  tree: Accessor<TreeMap>;
  current: Accessor<string>;
  getEntry(id: string): EntryNode;
  getCollection(id: string): CollectionNode;
}

type ItemDnD = ReturnType<typeof createExplorerItemDnD>;

const pathOf = (href: string): string => new URL(href, "https://andesine.app").pathname;
const collectionNodes = new Map<string, CollectionNode>();
const entryNodes = new Map<string, EntryNode>([[docsLink.href, { ...docsLink, outside: true }]]);
const staticTree: TreeMap = { [TREE_ROOT_ID]: { levels: [], items: [] } };
const addCollection = (collection: NavigationCollection, parentID: string): void => {
  const id = `${parentID}/${collection.label}`;

  collectionNodes.set(id, { label: collection.label });
  staticTree[parentID].levels.push(id);
  staticTree[id] = { levels: [], items: [] };
  collection.collections?.forEach((child) => addCollection(child, id));
  collection.links?.forEach((link) => {
    entryNodes.set(link.href, { ...link });
    staticTree[id].items.push(link.href);
  });
};

collections.forEach((collection) => addCollection(collection, TREE_ROOT_ID));

const ExplorerContext = createContext<ExplorerState>();
const useMenuActions = (id: string): MenuActions => {
  const [, { setRenaming, setExpanded }] = useTree();

  return {
    rename: () => setRenaming(id),
    reveal: (collectionID) => {
      setExpanded((expanded) => [...expanded, id]);
      setTimeout(() => setRenaming(collectionID));
    }
  };
};
// Copies `apps/web/src/pages/workspace/side-panel/explorer/explorer-entry.tsx`.
const ExplorerEntry: Component<ExplorerItemProps> = (props) => {
  const [{ isRenaming, isSelected }] = useTree();
  const explorer = useContext(ExplorerContext)!;
  const actions = useMenuActions(props.id);
  const [menuOpened, setMenuOpened] = createSignal(false);
  const [dnd, setDnD] = createSignal<ItemDnD>();
  let element!: HTMLElement;

  const entry = (): EntryNode => explorer.getEntry(props.id);
  const opened = (): boolean => {
    return (entry().draft ? entry().href : pathOf(entry().href)) === explorer.current();
  };
  const dragData = (): DragData | null => {
    const draft = entry().draft;

    if (!draft || isRenaming(props.id) || menuOpened()) return null;

    return { type: "entry", id: draft.id, label: draft.title };
  };
  const dropData = (): DropItem | null => {
    const draft = entry().draft;

    return draft ? { id: draft.id, parentID: draft.collectionID } : null;
  };

  onMount(() => setDnD(createExplorerItemDnD({ element, drag: dragData, drop: dropData })));

  return (
    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
      <div class="relative flex min-h-7.5">
        <div class="relative flex w-full" data-explorer-item>
          <TreeItem
            class="!overflow-visible text-row"
            id={props.id}
            label={entry().label}
            topLevel={props.topLevel}
            selectable
            ref={(current) => (element = current)}
            onClick={() => {
              if (entry().outside) location.assign(entry().href);
              else void navigate(entry().href);
            }}
            onRename={(name) => {
              const draft = entry().draft;

              if (draft && name.trim()) renameDraft(draft.id, name.trim());
            }}
            icon={
              <div class="relative flex h-full w-full items-center justify-center">
                <div
                  class={clsx(
                    "h-5 w-5 text-gray-400",
                    entry().icon ?? "i-lucide:file-text",
                    isSelected(props.id) && "bg-gradient-to-tr"
                  )}
                />
              </div>
            }
            actions={
              <>
                <Show
                  when={!entry().outside}
                  fallback={
                    <div class="flex h-7 w-7 shrink-0 items-center justify-center opacity-0 group-hover:opacity-100">
                      <div class="i-lucide:arrow-up-right h-4 w-4 text-gray-400" />
                    </div>
                  }
                >
                  <ItemMenu
                    title={entry().label}
                    items={getEntryMenu(entry(), actions)}
                    opened={opened()}
                    menuOpened={menuOpened()}
                    setMenuOpened={setMenuOpened}
                  />
                </Show>
                <Show when={opened() && !menuOpened()}>
                  <div class="absolute right-0 top-0.25 hidden h-7 w-7 items-center justify-center media-mouse:flex media-mouse:group-hover:hidden">
                    <div
                      class={clsx(
                        "h-3.5 w-3.5 bg-gradient-to-tr from-secondary via-primary to-secondary",
                        entry().draft ? "i-lucide:pencil" : "i-lucide:eye"
                      )}
                    />
                  </div>
                </Show>
              </>
            }
          />
        </div>
        <DropLine edge={dnd()?.edge() ?? null} />
      </div>
    </DropdownArea>
  );
};
// Copies `apps/web/src/pages/workspace/side-panel/explorer/explorer-collection.tsx`.
const ExplorerCollection: Component<ExplorerItemProps> = (props) => {
  const [{ isExpanded, isRenaming, isSelected }, { setExpanded, toggleExpanded }] = useTree();
  const explorer = useContext(ExplorerContext)!;
  const actions = useMenuActions(props.id);
  const [menuOpened, setMenuOpened] = createSignal(false);
  const [dnd, setDnD] = createSignal<ItemDnD>();
  const [subtreeDnD, setSubtreeDnD] = createSignal<Accessor<boolean>>();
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
    if (!local() || isRenaming(props.id) || menuOpened()) return null;

    return { type: "collection", id: props.id, label: collection().label };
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
          <div
            class={clsx(
              "absolute inset-0 -z-10 rounded-r-lg bg-gradient-to-r from-secondary via-primary to-transparent opacity-10",
              props.topLevel && "rounded-l-lg"
            )}
          />
        </Show>
        <div class="relative flex min-h-7.5">
          <div class="relative flex w-full" data-explorer-item>
            <TreeItem
              class="!overflow-visible text-row"
              id={props.id}
              label={collection().label}
              topLevel={props.topLevel}
              highlighted={draggedOver() && !isExpandedEmpty()}
              selectable
              ref={(current) => (element = current)}
              onClick={() => toggleExpanded(props.id)}
              onRename={(name) => {
                if (local() && name.trim()) renameCollection(props.id, name.trim());
              }}
              icon={
                <div class="relative flex h-full w-full items-center justify-center">
                  <div
                    class={clsx(
                      "h-5 w-5 text-gray-400 transition-transform",
                      (isSelected(props.id) || draggedOver()) && "bg-gradient-to-tr",
                      isExpanded(props.id)
                        ? "i-material-symbols:folder-open-rounded"
                        : "i-material-symbols:folder-rounded"
                    )}
                  />
                  <Show when={!local()}>
                    <Tooltip
                      content="View only"
                      placement="right"
                      wrapperClass="absolute h-3 w-3 bg-gray-100/80 rounded-full -bottom-0.5 -right-0.5"
                      fixed
                    >
                      <div class="flex h-3 w-3 items-center justify-center rounded-full">
                        <div class="i-material-symbols:lock h-2 w-2 text-gray-500" />
                      </div>
                    </Tooltip>
                  </Show>
                </div>
              }
              actions={
                <ItemMenu
                  title={collection().label}
                  items={getCollectionMenu(local() ? props.id : null, actions)}
                  menuOpened={menuOpened()}
                  setMenuOpened={setMenuOpened}
                />
              }
            />
          </div>
          <DropLine edge={dnd()?.edge() ?? null} />
        </div>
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
// The root's drop area, to move items out of collections.
const RootLevel: ParentComponent = (props) => {
  let element!: HTMLDivElement;

  onMount(() => createSubtreeDnD(element, null));

  return (
    <div ref={element} class="relative isolate flex min-h-full flex-1 flex-col">
      <TreeSelection />
      {props.children}
    </div>
  );
};
// Copies the app's explorer panel: `apps/web/src/pages/workspace/side-panel/explorer/index.tsx`.
const Explorer: Component<ExplorerProps> = (props) => {
  const [workspace, setWorkspace] = createSignal<DraftWorkspace>({ collections: [], entries: [] });
  const [current, setCurrent] = createSignal(props.current);
  const [initialExpanded, setInitialExpanded] = createSignal(Object.keys(staticTree));

  // Local items come first; entries in a missing collection show in the root.
  const tree = (): TreeMap => {
    const { collections, entries } = workspace();
    const collectionIDs = new Set(collections.map((collection) => collection.id));
    const localTree: TreeMap = Object.fromEntries(
      [TREE_ROOT_ID, ...collectionIDs].map((id) => [id, { levels: [], items: [] }])
    );
    const levelOf = (id: string | null): string => {
      return id && collectionIDs.has(id) ? id : TREE_ROOT_ID;
    };

    collections.forEach((collection) => {
      localTree[levelOf(collection.parentID)].levels.push(collection.id);
    });
    entries.forEach((entry) => {
      localTree[levelOf(entry.collectionID)].items.push(getDraftHref(entry.id));
    });

    return {
      ...staticTree,
      ...localTree,
      [TREE_ROOT_ID]: {
        levels: [...localTree[TREE_ROOT_ID].levels, ...staticTree[TREE_ROOT_ID].levels],
        items: [...localTree[TREE_ROOT_ID].items, docsLink.href]
      }
    };
  };
  const getEntry = (id: string): EntryNode => {
    const draft = workspace().entries.find((current) => getDraftHref(current.id) === id);

    return draft ? { label: draft.title, href: id, draft } : entryNodes.get(id)!;
  };
  const getCollection = (id: string): CollectionNode => {
    const local = workspace().collections.find((collection) => collection.id === id);

    return local ? { label: local.name, local } : collectionNodes.get(id)!;
  };
  const update = (): void => {
    const onDraftPage = location.pathname === "/try/";

    setWorkspace(readWorkspace());
    setCurrent(onDraftPage ? `/try/${location.search}` : props.current);
  };

  onMount(() => {
    update();
    setInitialExpanded(Object.keys(tree()));
    onCleanup(onDraftsChange(update));
    onCleanup(monitorExplorerDrops());
  });

  return (
    <ExplorerContext.Provider value={{ tree, current, getEntry, getCollection }}>
      <TreeProvider tree={tree} initialExpanded={initialExpanded}>
        <TreeRoot>
          <nav
            aria-label="Explorer"
            class="flex min-h-0 w-full flex-1 select-none flex-col items-start justify-center"
          >
            <PanelLayout
              title="Explorer"
              titleClass="flex-1"
              headerClass="group/explorer-header gap-2"
              class="flex-1"
              headerActions={<HeaderMenu />}
            >
              <RootLevel>
                <TreeLevel
                  levelID={TREE_ROOT_ID}
                  tree={tree}
                  renderLevel={(id) => <ExplorerCollection id={id} topLevel />}
                  renderItem={(id) => <ExplorerEntry id={id} topLevel />}
                />
              </RootLevel>
            </PanelLayout>
          </nav>
        </TreeRoot>
      </TreeProvider>
    </ExplorerContext.Provider>
  );
};

export { Explorer };
