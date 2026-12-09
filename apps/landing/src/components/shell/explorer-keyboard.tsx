import { getCollectionMenu, getRootMenu, useMenuActions } from "./explorer-menus";
import { TREE_ROOT_ID, TreeKeyboard, type TreeMap, useTree } from "@andesine/components/tree";
import { type Accessor, type ParentComponent } from "solid-js";

interface ExplorerKeyboardProps {
  tree: Accessor<TreeMap>;
  isLocal(collectionID: string): boolean;
}

const CREATE_SHORTCUTS = { entry: "$mod+e", collection: "$mod+shift+c" } as const;

// As `use-explorer-keyboard.ts` in the app, on the landing page's tree.
const ExplorerKeyboard: ParentComponent<ExplorerKeyboardProps> = (props) => {
  const [
    { focusedID, isExpanded, selection },
    { setExactSelection, setExpanded, toggleExpanded }
  ] = useTree();
  const actions = useMenuActions();
  const focusItem = (id: string): void => {
    const root = document.activeElement?.closest("[data-tree-keyboard]");
    const element = root?.querySelector<HTMLElement>(`[data-tree-item="${CSS.escape(id)}"]`);

    setExactSelection([]);
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: "nearest" });
  };
  const parentOf = (id: string): string | undefined => {
    return Object.entries(props.tree()).find(([levelID, level]) => {
      return levelID !== TREE_ROOT_ID && (level.levels.includes(id) || level.items.includes(id));
    })?.[0];
  };
  // Right expands a collection, then enters it; left collapses it, then goes to the parent.
  const navigateHierarchy = (direction: "left" | "right"): boolean => {
    const id = focusedID();
    const level = id ? props.tree()[id] : undefined;

    if (!id) return false;

    if (direction === "right") {
      const child = level?.levels[0] ?? level?.items[0];

      if (!level) return false;

      if (!isExpanded(id)) toggleExpanded(id);
      else if (child) focusItem(child);

      return true;
    }

    if (level && isExpanded(id)) {
      toggleExpanded(id);

      return true;
    }

    const parentID = parentOf(id);

    if (parentID) focusItem(parentID);

    return Boolean(parentID);
  };
  // As the app: in the targeted collection, or in the targeted entry's one; else in the root.
  const createForCommandTarget = (type: "entry" | "collection"): boolean => {
    const selected = selection();
    const targetID = selected.length ? (selected.length === 1 ? selected[0] : null) : focusedID();
    const parentID = targetID && (props.tree()[targetID] ? targetID : parentOf(targetID));
    const menu = parentID
      ? getCollectionMenu(props.isLocal(parentID) ? parentID : null, actions)
      : getRootMenu(actions);
    const item = menu.flat().find((current) => current.shortcut === CREATE_SHORTCUTS[type]);

    if (item && parentID) {
      setExpanded((expanded) => (expanded.includes(parentID) ? expanded : [...expanded, parentID]));
    }

    void item?.onClick?.();

    return Boolean(item);
  };

  return (
    <TreeKeyboard
      navigateHierarchy={navigateHierarchy}
      createForCommandTarget={createForCommandTarget}
    >
      {props.children}
    </TreeKeyboard>
  );
};

export { ExplorerKeyboard };
