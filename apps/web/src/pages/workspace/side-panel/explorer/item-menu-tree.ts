import { useTree } from "@andesine/components/tree";
import { setRevealedItem } from "./explorer-view";

interface ItemMenuTree {
  selection(): string[];
  setExpanded(update: (expanded: string[]) => string[]): void;
  setRenaming(id: string): void;
  setSelection(selection: string[]): void;
}

const useItemMenuTree = (): ItemMenuTree => {
  const [{ selection }, { setExpanded, setRenaming, setSelection }] = useTree();

  return { selection, setExpanded, setRenaming, setSelection };
};
/** For an item's menu outside the explorer: names are edited in the explorer, which opens for it. */
const createRevealingTree = (itemID: string): ItemMenuTree => ({
  selection: () => [itemID],
  setExpanded: () => {},
  setRenaming: (id) => setRevealedItem({ id, rename: true }),
  setSelection: () => {}
});

export { createRevealingTree, useItemMenuTree };
export type { ItemMenuTree };
