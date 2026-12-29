import { type DraftWorkspace, getDraftHref } from "./drafts";
import { type EntryNode } from "./explorer-menus";
import { collections, docsLink, githubLink, type NavigationCollection } from "../../navigation";
import { TREE_ROOT_ID, type TreeMap } from "@andesine/components/tree";
import { createSignal } from "solid-js";

interface CollectionNode {
  label: string;
  // Local collections can change; the others are view-only.
  local?: { parentID: string | null };
}

interface RevealedItem {
  id: string;
  rename?: boolean;
}

// The item the breadcrumbs ask the explorer to show, as the islands share the module.
const [revealedItem, setRevealedItem] = createSignal<RevealedItem>();
// The site's pages, as view-only collections and entries.
const collectionNodes = new Map<string, CollectionNode>();
const collapsedIDs = new Set<string>();
const entryNodes = new Map<string, EntryNode>(
  [githubLink, docsLink].map((link) => [link.href, { ...link, outside: true }])
);
const staticTree: TreeMap = { [TREE_ROOT_ID]: { levels: [], items: [] } };
const addCollection = (collection: NavigationCollection, parentID: string): void => {
  const id = `${parentID}/${collection.label}`;

  collectionNodes.set(id, { label: collection.label });
  if (collection.collapsed) collapsedIDs.add(id);

  staticTree[parentID].levels.push(id);
  staticTree[id] = { levels: [], items: [] };
  collection.collections?.forEach((child) => addCollection(child, id));
  collection.links?.forEach((link) => {
    entryNodes.set(link.href, { ...link });
    staticTree[id].items.push(link.href);
  });
};

collections.forEach((collection) => addCollection(collection, TREE_ROOT_ID));

// Local collections come after the site's; entries in a missing collection show in the root.
const buildTree = (workspace: DraftWorkspace): TreeMap => {
  const { collections, entries } = workspace;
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
      items: [...localTree[TREE_ROOT_ID].items, githubLink.href, docsLink.href]
    }
  };
};
const getInitialExpanded = (tree: TreeMap): string[] => {
  return Object.keys(tree).filter((id) => !collapsedIDs.has(id));
};
const pathOf = (href: string): string => new URL(href, "https://andesine.app").pathname;
const getPageID = (path: string): string | undefined => {
  return [...entryNodes.keys()].find((href) => pathOf(href) === path);
};
// From the top-level collection to the direct parent.
const getParentIDs = (tree: TreeMap, id: string): string[] => {
  const parentID = Object.keys(tree).find((levelID) => {
    return tree[levelID].levels.includes(id) || tree[levelID].items.includes(id);
  });

  if (!parentID || parentID === TREE_ROOT_ID) return [];

  return [...getParentIDs(tree, parentID), parentID];
};
const getEntryNode = (workspace: DraftWorkspace, id: string): EntryNode => {
  const draft = workspace.entries.find((current) => getDraftHref(current.id) === id);

  return draft ? { label: draft.title, href: id, draft } : entryNodes.get(id)!;
};
const getCollectionNode = (workspace: DraftWorkspace, id: string): CollectionNode => {
  const local = workspace.collections.find((collection) => collection.id === id);

  return local ? { label: local.name, local } : collectionNodes.get(id)!;
};

export {
  buildTree,
  getCollectionNode,
  getEntryNode,
  getInitialExpanded,
  getPageID,
  getParentIDs,
  pathOf,
  revealedItem,
  setRevealedItem,
  type CollectionNode
};
