import {
  createCollection,
  createDraft,
  deleteItems,
  type Draft,
  type DraftItems,
  getDraftHref
} from "./drafts";
import { signedIn } from "./auth";
import { openSignUp } from "./sign-up-dialog";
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
// Labels and icons follow `use-collection-menu.tsx` and `use-entry-menu.tsx` in the app.
const signUp = (item: MenuItem): MenuItem => ({ ...item, onClick: openSignUp });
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

  return [signedIn() ? items.map(signUp) : items];
};
// Without `id`, the menu of a view-only collection.
const getCollectionMenu = (id: string | null, actions: MenuActions): MenuItem[][] => {
  return [
    [rename("Rename collection", actions, Boolean(id))],
    [signUp({ label: "Add schema", icon: "i-tabler:pyramid-plus" })],
    id ? [newEntry(id), newCollection(id, actions)] : [signUp(newEntry(null))],
    [
      signUp({ label: "Manage access", icon: "i-lucide:shield" }),
      signUp({ label: id ? "Restrict access" : "Derestrict access", icon: "i-lucide:lock" })
    ],
    [signUp({ label: "Publish collection", icon: "i-material-symbols:publish-rounded" })],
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
    [signUp({ label: "Publish current", icon: "i-material-symbols:publish-rounded" })],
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
  getCollectionMenu,
  getEntryMenu,
  getRootMenu,
  getSelectionMenu,
  useMenuActions,
  type EntryNode,
  type MenuActions
};
