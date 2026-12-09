import {
  createCollection,
  createDraft,
  deleteCollection,
  deleteDraft,
  type Draft,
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
}

// Without `id`, the actions of the explorer's root.
const useMenuActions = (id?: string): MenuActions => {
  const [, { setRenaming, setExpanded }] = useTree();

  return {
    rename: () => id && setRenaming(id),
    reveal: (collectionID) => {
      if (id) setExpanded((expanded) => [...expanded, id]);

      setTimeout(() => setRenaming(collectionID));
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
const deleteItem = (onClick?: () => void): MenuItem => {
  const item = { label: "Delete", icon: "i-lucide:trash", shortcut: "$mod+backspace" };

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
      deleteItem(id ? () => deleteCollection(id) : undefined)
    ]
  ];
};
const getEntryMenu = (entry: EntryNode, actions: MenuActions): MenuItem[][] => {
  return [
    [rename("Rename entry", actions, Boolean(entry.draft))],
    [signUp({ label: "Publish current", icon: "i-material-symbols:publish-rounded" })],
    [
      deleteItem(entry.draft ? () => deleteDraft(entry.draft!.id) : undefined)
    ]
  ];
};

export {
  getCollectionMenu,
  getEntryMenu,
  getRootMenu,
  useMenuActions,
  type EntryNode,
  type MenuActions
};
