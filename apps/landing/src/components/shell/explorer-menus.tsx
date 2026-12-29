import {
  createCollection,
  createDraft,
  deleteItems,
  type Draft,
  type DraftItems,
  getDraftHref
} from "./drafts";
import { signedIn } from "./auth";
import { setRevealedItem } from "./explorer-tree";
import { type FeatureID, getFeatureItems, openFeature, signIn } from "./feature-menu";
import { type MenuItem } from "@andesine/components";
import { useTree } from "@andesine/components/tree";
import { navigate } from "astro:transitions/client";

interface EntryNode {
  label: string;
  href: string;
  icon?: string;
  outside?: boolean;
  draft?: Draft;
}

interface MenuActions {
  rename(): void;
  // Shows a new collection, to rename it.
  reveal(id: string): void;
  // Deletes the items and clears the selection.
  delete(items: DraftItems): void;
}

// Without `id`, the actions of the explorer's root.
const useMenuActions = (id?: string): MenuActions => {
  const [, { setExactSelection, setRenaming, setExpanded }] = useTree();

  return {
    rename: () => id && setRenaming(id),
    reveal: (collectionID) => {
      if (id) setExpanded((expanded) => [...expanded, id]);

      setTimeout(() => setRenaming(collectionID));
    },
    delete: (items) => {
      deleteItems(items);
      setExactSelection([]);
    }
  };
};
// For an item's menu outside the explorer: names are edited in the explorer, which opens for it.
const createRevealingActions = (id: string): MenuActions => ({
  rename: () => setRevealedItem({ id, rename: true }),
  reveal: (collectionID) => setRevealedItem({ id: collectionID, rename: true }),
  delete: deleteItems
});
// Labels and icons follow `use-collection-menu.tsx` and `use-entry-menu.tsx` in the app.
// Locked items show the feature in a sub-menu; `onClick` is for their shortcuts.
const signUp = (item: MenuItem, feature: FeatureID = "workspace"): MenuItem => {
  if (signedIn()) return { ...item, onClick: signIn };

  return {
    ...item,
    items: getFeatureItems(feature),
    hideChevron: true,
    onClick: () => openFeature(feature)
  };
};
const newEntry = (collectionID: string | null): MenuItem => {
  return {
    label: "New entry",
    icon: "i-lucide:file-plus-2",
    shortcut: "$mod+e",
    onClick: () => {
      void navigate(getDraftHref(createDraft(collectionID).id));
    }
  };
};
const newCollection = (parentID: string | null, actions: MenuActions): MenuItem => {
  return {
    label: "New collection",
    icon: "i-material-symbols:create-new-folder-outline-rounded",
    shortcut: "$mod+shift+c",
    onClick: () => actions.reveal(createCollection(parentID).id)
  };
};
const rename = (label: string, actions: MenuActions, local: boolean): MenuItem => {
  const item = { label, icon: "i-lucide:pencil", shortcut: "f2" };

  return local ? { ...item, onClick: actions.rename } : signUp(item);
};
const deleteItem = (onClick?: () => void, label = "Delete"): MenuItem => {
  const item = { label, icon: "i-lucide:trash", shortcut: "$mod+backspace" };

  return onClick ? { ...item, color: "danger", onClick } : signUp({ ...item, color: "danger" });
};
const getRootMenu = (actions: MenuActions): MenuItem[][] => {
  const items = [newEntry(null), newCollection(null, actions)];

  return [signedIn() ? items.map((item) => signUp(item)) : items];
};
// Without `id`, the menu of a view-only collection.
const getCollectionMenu = (id: string | null, actions: MenuActions): MenuItem[][] => {
  return [
    [rename("Rename collection", actions, Boolean(id))],
    [signUp({ label: "Add schema", icon: "i-tabler:pyramid-plus" }, "schemas")],
    id ? [newEntry(id), newCollection(id, actions)] : [signUp(newEntry(null))],
    [
      signUp({ label: "Manage access", icon: "i-lucide:shield" }, "access"),
      signUp(
        { label: id ? "Restrict access" : "Derestrict access", icon: "i-lucide:lock" },
        "access"
      )
    ],
    [
      signUp(
        { label: "Publish collection", icon: "i-material-symbols:publish-rounded" },
        "publishing"
      )
    ],
    [
      // The draft editor leaves a draft deleted with its collection.
      deleteItem(id ? () => actions.delete({ entryIDs: [], collectionIDs: [id] }) : undefined)
    ]
  ];
};
const getEntryMenu = (entry: EntryNode, actions: MenuActions): MenuItem[][] => {
  const draftID = entry.draft?.id;

  return [
    [rename("Rename entry", actions, Boolean(entry.draft))],
    [
      signUp({ label: "Publish current", icon: "i-material-symbols:publish-rounded" }, "publishing")
    ],
    [
      deleteItem(
        draftID ? () => actions.delete({ entryIDs: [draftID], collectionIDs: [] }) : undefined
      )
    ]
  ];
};
// As the app's menu for several selected items; without `items`, some aren't drafts.
const getSelectionMenu = (
  count: number,
  items: DraftItems | null,
  actions: MenuActions
): MenuItem[][] => {
  return [[deleteItem(items ? () => actions.delete(items) : undefined, `Delete ${count} items`)]];
};

export {
  createRevealingActions,
  getCollectionMenu,
  getEntryMenu,
  getRootMenu,
  getSelectionMenu,
  useMenuActions,
  type EntryNode,
  type MenuActions
};
