import { Checkbox } from "@andesine/components";
import clsx from "clsx";
import {
  type Accessor,
  type Component,
  createContext,
  createEffect,
  Show,
  untrack,
  useContext
} from "solid-js";
import { Tree, TreeItem, TreeLevel, type TreeMap, useTree } from "@andesine/components/tree";
import { useWorkspace } from "#web/context/workspace";

interface CollectionNode {
  id: string;
  name: string;
  ancestors: string[];
  children: string[];
  restricted: boolean;
}
interface CollectionTreeContextValue {
  collectionCount: Accessor<number>;
  selectedCount: Accessor<number>;
  disabled: Accessor<boolean>;
  nodes: Accessor<Map<string, CollectionNode>>;
  selectedIDs: Accessor<string[]>;
  treeMap: Accessor<TreeMap>;
  getState(id: string): CollectionState;
  /** Covered by a selected ancestor, in independent mode. */
  isIncluded(id: string): boolean;
  independent: Accessor<boolean>;
  setSelected(id: string, selected: boolean): void;
}
interface CollectionNodeItemProps {
  id: string;
}
interface CollectionTreeProps {
  initialExpanded: string[];
}

type CollectionState = boolean | "indeterminate";

const ALL_COLLECTIONS_ID = "webhook-all-collections";
const CollectionTreeContext = createContext<CollectionTreeContextValue>();

const useCollectionTree = () => useContext(CollectionTreeContext)!;
const CollectionNodeItem: Component<CollectionNodeItemProps> = (props) => {
  const tree = useCollectionTree();
  const { currentWorkspace } = useWorkspace();
  const [{ isExpanded }, { toggleExpanded }] = useTree();
  const all = () => props.id === ALL_COLLECTIONS_ID;
  const workspaceLogo = () => currentWorkspace()?.logo;
  const node = () => tree.nodes().get(props.id);
  const expandable = () => all() || Boolean(node()?.children.length);
  const state = () => tree.getState(props.id);
  const icon = () => {
    if (all()) return "i-lucide:hexagon";
    if (!expandable()) return "i-material-symbols:folder-open-rounded";

    return isExpanded(props.id)
      ? "i-material-symbols:folder-open-rounded"
      : "i-material-symbols:folder-rounded";
  };

  return (
    <div class="relative w-full">
      <TreeItem
        id={props.id}
        label={all() ? currentWorkspace()?.name || "Workspace" : node()?.name || ""}
        topLevel={all()}
        class="text-row"
        icon={
          <Show
            when={all() && workspaceLogo()}
            fallback={
              <div
                class={clsx(
                  "h-5 w-5 text-gray-400",
                  icon(),
                  (state() !== false || tree.isIncluded(props.id)) && "bg-gradient-to-tr"
                )}
              />
            }
          >
            {(logo) => (
              <img
                src={logo()}
                alt={`${currentWorkspace()?.name} logo`}
                class="h-5 w-5 rounded-md object-contain"
              />
            )}
          </Show>
        }
        onClick={() => {
          if (expandable()) toggleExpanded(props.id);
        }}
        actions={
          <Show when={!tree.disabled()}>
            <div
              class={clsx(
                "flex h-7 w-7 shrink-0 items-center justify-center",
                // Own selections stay visible in independent mode.
                !(tree.independent() && state() === true) &&
                  "media-mouse:hidden media-mouse:group-hover:flex"
              )}
              onClick={(event) => event.stopPropagation()}
            >
              <Checkbox
                checked={state()}
                label={all() ? "All collections" : node()?.name}
                controlClass="h-4.5 w-4.5"
                iconClass="h-3.5 w-3.5"
                setChecked={(selected) => tree.setSelected(props.id, selected)}
              />
            </div>
          </Show>
        }
      />
      <TreeLevel
        levelID={props.id}
        tree={tree.treeMap}
        emptyMessage="No collections"
        renderLevel={(id) => <CollectionNodeItem id={id} />}
      />
    </div>
  );
};
const SelectionBackdrop: Component = () => {
  const tree = useCollectionTree();
  const [{ selection }, { setExactSelection }] = useTree();

  createEffect(() => {
    const selectedIDs = tree.selectedIDs();
    const current = selection();
    const same =
      current.length === selectedIDs.length && selectedIDs.every((id) => current.includes(id));

    if (!same) setExactSelection(selectedIDs);
  });

  return null;
};
const CollectionTree: Component<CollectionTreeProps> = (props) => {
  const tree = useCollectionTree();
  // Captured once when opened: a reactive value would reset expansion on every change.
  const initialExpanded = untrack(() => props.initialExpanded);
  return (
    <div class="flex flex-col w-full">
      <span
        class={clsx(
          "px-1.5 pt-0.5 text-xs text-gray-400",
          tree.collectionCount() > 0 ? "pb-1" : "pb-0.5"
        )}
      >
        {tree.selectedCount()} of {tree.collectionCount()} selected
      </span>
      <Tree
        tree={tree.treeMap}
        initialExpanded={() => initialExpanded}
        renderLevel={(id) => <CollectionNodeItem id={id} />}
      >
        <SelectionBackdrop />
      </Tree>
    </div>
  );
};

export { ALL_COLLECTIONS_ID, CollectionTree, CollectionTreeContext };
export type { CollectionNode, CollectionState, CollectionTreeContextValue };
