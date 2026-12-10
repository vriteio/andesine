import { captureEvent } from "../shared/analytics";
import { notify } from "./notifications";
import type { EditorProps } from "@andesine/editor";

interface Draft {
  id: string;
  title: string;
  content: NonNullable<EditorProps["content"]>;
  collectionID: string | null;
  updatedAt: number;
  // Seeded and not edited yet; not moved into the workspace on sign-up.
  seed?: boolean;
}

interface DraftCollection {
  id: string;
  name: string;
  parentID: string | null;
}

interface DraftItems {
  entryIDs: string[];
  collectionIDs: string[];
}

interface DraftWorkspace {
  collections: DraftCollection[];
  entries: Draft[];
}

type Edge = "top" | "bottom";

// Read by `apps/web/src/pages/workspace/landing-drafts-dialog.tsx` after sign-up.
const STORAGE_KEY = "andesine:workspace";
const CHANGE_EVENT = "andesine:workspace-change";
// Set while a sign-in is away at its provider; the app then drops the drafts.
const DISCARD_KEY = "andesine:discard-workspace";
const SEED_COLLECTION_ID = "col_drafts";
// As `MAX_CONTENT_NAME_LENGTH` in `packages/private/contracts/src/content/name.ts`.
const MAX_NAME_LENGTH = 300;
const text = (value: string, marks?: Array<{ type: string }>): Record<string, unknown> => {
  return marks ? { type: "text", marks, text: value } : { type: "text", text: value };
};
const paragraph = (...content: Array<Record<string, unknown>>): Record<string, unknown> => {
  return { type: "paragraph", content };
};
const heading = (value: string): Record<string, unknown> => {
  return { type: "heading", attrs: { level: 2 }, content: [text(value)] };
};
const bulletList = (...items: Array<Array<Record<string, unknown>>>): Record<string, unknown> => {
  return {
    type: "bulletList",
    content: items.map((content) => ({ type: "listItem", content: [paragraph(...content)] }))
  };
};
const createContent = (
  title: string,
  summary: string,
  content: Array<Record<string, unknown>>
): Draft["content"] => {
  return {
    type: "doc",
    content: [
      { type: "title", content: [text(title)] },
      {
        type: "property",
        attrs: { type: "select", label: "Status", value: "Draft", options: ["Draft", "Ready"] }
      },
      {
        type: "property",
        attrs: {
          type: "multi-select",
          label: "Tags",
          value: ["Guide"],
          options: ["Guide", "Changelog", "Internal"]
        }
      },
      { type: "fragment", attrs: { name: "Summary" }, content: [paragraph(text(summary))] },
      { type: "fragment", attrs: { name: "Content" }, content }
    ]
  };
};
const createSeed = (): DraftWorkspace => {
  return {
    collections: [{ id: SEED_COLLECTION_ID, name: "Drafts", parentID: null }],
    entries: [
      {
        id: "try-it-here",
        title: "Try it here",
        collectionID: SEED_COLLECTION_ID,
        updatedAt: Date.now(),
        seed: true,
        content: createContent(
          "Try it here",
          "A short tour of the editor. Your changes stay in this browser.",
          [
            paragraph(text("This entry is yours. Edit anything; it saves as you type.")),
            heading("First steps"),
            bulletList(
              [text("Type "), text("/", [{ type: "code" }]), text(" to add blocks and elements.")],
              [text("Select text to format it.")],
              [text("Edit the properties and fragments above. Your apps read them on their own.")],
              [
                text("In the explorer, right-click an item to create, rename or delete it. "),
                text("Drag items to move them.")
              ]
            ),
            heading("Do more in your workspace"),
            {
              type: "element",
              attrs: { name: "Callout", props: { type: "info" }, selfClosing: false },
              content: [
                paragraph(
                  text(
                    "Sign up to write with your team in real time, publish sites and docs, and connect AI agents. Your drafts move into your new workspace."
                  )
                )
              ]
            }
          ]
        )
      }
    ]
  };
};

let storageFailed = false;

const getID = (): string => crypto.randomUUID().slice(0, 8);
// As the API's `validName`, so the drafts can be added to a workspace after sign-up.
const validateName = (name: string): string | undefined => {
  const trimmed = name.normalize("NFC").trim();

  if (trimmed.length > MAX_NAME_LENGTH) return `Name cannot exceed ${MAX_NAME_LENGTH} characters`;
  if (trimmed.includes("/") || trimmed === "." || trimmed === "..") {
    return "Name cannot contain / or be . or ..";
  }
};
const readWorkspace = (): DraftWorkspace => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (stored === null) return createSeed();

    const workspace: Partial<DraftWorkspace> = JSON.parse(stored);

    return {
      collections: Array.isArray(workspace.collections) ? workspace.collections : [],
      entries: Array.isArray(workspace.entries) ? workspace.entries : []
    };
  } catch {
    return createSeed();
  }
};
const writeWorkspace = (workspace: DraftWorkspace): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    if (storageFailed) return;

    storageFailed = true;
    notify({ type: "error", text: "Couldn't save the drafts in this browser" });
  }
};
const clearDrafts = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Without storage, there's nothing to clear.
  }
};
const setDiscardOnSignIn = (discard: boolean): void => {
  try {
    if (discard) localStorage.setItem(DISCARD_KEY, "true");
    else localStorage.removeItem(DISCARD_KEY);
  } catch {
    // Without storage, there are no drafts to discard.
  }
};
const updateWorkspace = (update: (workspace: DraftWorkspace) => DraftWorkspace): void => {
  writeWorkspace(update(readWorkspace()));
};
// Moves the item to the end of the list, or next to the target item.
const place = <T extends { id: string }>(
  list: T[],
  item: T,
  targetID?: string | null,
  edge: Edge = "top"
): T[] => {
  const rest = list.filter((current) => current.id !== item.id);
  const targetIndex = rest.findIndex((current) => current.id === targetID);

  if (targetIndex < 0) return [...rest, item];

  rest.splice(targetIndex + (edge === "bottom" ? 1 : 0), 0, item);

  return rest;
};
const readDrafts = (): Draft[] => readWorkspace().entries;
const saveDraft = (draft: Draft): void => {
  updateWorkspace((workspace) => ({
    ...workspace,
    entries: workspace.entries.map((current) => {
      return current.id === draft.id ? { ...draft, seed: undefined } : current;
    })
  }));
};
const createDraft = (collectionID: string | null = SEED_COLLECTION_ID): Draft => {
  const draft: Draft = {
    id: getID(),
    title: "Untitled",
    collectionID,
    updatedAt: Date.now(),
    content: createContent("Untitled", "A short summary your apps can read on its own.", [
      paragraph(text("Type "), text("/", [{ type: "code" }]), text(" to add blocks and elements."))
    ])
  };

  updateWorkspace((workspace) => ({ ...workspace, entries: [...workspace.entries, draft] }));
  captureEvent("draft_created");

  return draft;
};
const renameDraft = (id: string, title: string): void => {
  const draft = readDrafts().find((current) => current.id === id);
  const content = draft?.content.content ?? [];

  if (!draft) return;

  saveDraft({
    ...draft,
    title,
    updatedAt: Date.now(),
    content: {
      ...draft.content,
      content: [{ type: "title", content: [text(title)] }, ...content.slice(1)]
    }
  });
};
const createCollection = (parentID: string | null): DraftCollection => {
  const collection = { id: `col_${getID()}`, name: "New collection", parentID };

  updateWorkspace((workspace) => ({
    ...workspace,
    collections: [...workspace.collections, collection]
  }));

  return collection;
};
const renameCollection = (id: string, name: string): void => {
  updateWorkspace((workspace) => ({
    ...workspace,
    collections: workspace.collections.map((current) => {
      return current.id === id ? { ...current, name } : current;
    })
  }));
};
const getDescendantIDs = (collections: DraftCollection[], id: string): string[] => {
  return [
    id,
    ...collections
      .filter((collection) => collection.parentID === id)
      .flatMap((collection) => getDescendantIDs(collections, collection.id))
  ];
};
// The collections with all their nested collections.
const getSubtreeIDs = (collections: DraftCollection[], ids: string[]): string[] => {
  return ids.flatMap((id) => getDescendantIDs(collections, id));
};
// Deletes the collections with their content.
const deleteItems = (items: DraftItems): void => {
  updateWorkspace((workspace) => {
    const removedIDs = getSubtreeIDs(workspace.collections, items.collectionIDs);

    return {
      collections: workspace.collections.filter((current) => !removedIDs.includes(current.id)),
      entries: workspace.entries.filter((current) => {
        const removed = items.entryIDs.includes(current.id);

        return !removed && !removedIDs.includes(current.collectionID ?? "");
      })
    };
  });
};
// Places the items in order: the first next to the target, each next one after the previous.
const placeAll = <T extends { id: string }>(
  list: T[],
  items: T[],
  targetID?: string,
  edge?: Edge
): T[] => {
  let anchorID = targetID;
  let anchorEdge = edge;

  return items.reduce((current, item) => {
    const anchored = current.some((other) => other.id === anchorID && other.id !== item.id);
    const next = place(current, item, anchored ? anchorID : undefined, anchorEdge);

    if (anchored) {
      anchorID = item.id;
      anchorEdge = "bottom";
    }

    return next;
  }, list);
};
// Items inside a moved collection move with it, and no collection goes into its own subtree.
const moveItems = (items: DraftItems, parentID: string | null, targetID?: string, edge?: Edge) => {
  updateWorkspace((workspace) => {
    const movedIDs = getSubtreeIDs(workspace.collections, items.collectionIDs);
    const collections = workspace.collections.filter((collection) => {
      const nested = items.collectionIDs.some((id) => {
        return (
          id !== collection.id &&
          getDescendantIDs(workspace.collections, id).includes(collection.id)
        );
      });
      const intoOwnSubtree = getDescendantIDs(workspace.collections, collection.id).includes(
        parentID ?? ""
      );

      return items.collectionIDs.includes(collection.id) && !nested && !intoOwnSubtree;
    });
    const entries = workspace.entries.filter((entry) => {
      return items.entryIDs.includes(entry.id) && !movedIDs.includes(entry.collectionID ?? "");
    });

    return {
      collections: placeAll(
        workspace.collections,
        collections.map((collection) => ({ ...collection, parentID })),
        targetID,
        edge
      ),
      entries: placeAll(
        workspace.entries,
        entries.map((entry) => ({ ...entry, collectionID: parentID })),
        targetID,
        edge
      )
    };
  });
};
const getDraftHref = (id: string): string => `/try/?draft=${id}`;
// Also follows changes from other tabs.
const onDraftsChange = (callback: () => void): (() => void) => {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
};

export {
  clearDrafts,
  createCollection,
  createDraft,
  deleteItems,
  getDraftHref,
  getDescendantIDs,
  MAX_NAME_LENGTH,
  moveItems,
  onDraftsChange,
  readDrafts,
  readWorkspace,
  renameCollection,
  renameDraft,
  saveDraft,
  setDiscardOnSignIn,
  validateName,
  type Draft,
  type DraftItems,
  type DraftWorkspace,
  type Edge
};
