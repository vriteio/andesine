import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  on,
  type ParentComponent,
  useContext
} from "solid-js";
import { useParams } from "@solidjs/router";
import { TREE_ROOT_ID, TreeProvider, type TreeMap, useTree } from "@andesine/components/tree";
import { getRequestEvent } from "solid-js/web";
import { useWorkspace } from "#web/context/workspace";
import { usePublishing } from "#web/context/publishing";
import { sortExplorerCollectionIDs } from "./sort-collections";
import { sortExplorerEntryIDs } from "./sort-entries";
import { createExplorerTrash, ExplorerTrashProvider, TRASH_ID_PREFIX } from "./trash-context";

interface ExplorerView {
  /** Whether the built-ins, e.g. `.Trash`, show at the root. */
  showHidden: Accessor<boolean>;
  setShowHidden(show: boolean): void;
}

const EXPLORER_STATE_COOKIE = "explorer-state";
const SHOW_HIDDEN_COOKIE_PREFIX = "explorer-show-hidden-";
const ExplorerViewContext = createContext<ExplorerView>();

const readCookieValue = (cookieHeader: string, name: string) => {
  const prefix = `${name}=`;

  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
};

const parseExpandedCookie = (value: string | undefined | null) => {
  if (!value) {
    return {} as Record<string, string[]>;
  }

  try {
    const parsedValue = JSON.parse(decodeURIComponent(value));

    if (!parsedValue || typeof parsedValue !== "object") {
      return {} as Record<string, string[]>;
    }

    return Object.fromEntries(
      Object.entries(parsedValue).map(([workspaceID, expanded]) => [
        workspaceID,
        Array.isArray(expanded)
          ? expanded.filter((value): value is string => typeof value === "string")
          : []
      ])
    ) as Record<string, string[]>;
  } catch {
    return {} as Record<string, string[]>;
  }
};

/** A cookie from the request on the server, or from the document in the browser. */
const readCookie = (name: string) => {
  const event = getRequestEvent();
  const cookieHeader = event
    ? event.request.headers.get("cookie") || ""
    : typeof document === "undefined"
      ? ""
      : document.cookie;

  return readCookieValue(cookieHeader, name);
};
const readExplorerStateCookie = () => parseExpandedCookie(readCookie(EXPLORER_STATE_COOKIE));

const ExplorerProvider: ParentComponent = (props) => {
  const { content, currentSession, currentWorkspace } = useWorkspace();
  const publishing = usePublishing();
  const params = useParams<{ workspaceID?: string }>();
  const currentWorkspaceID = () => params.workspaceID || null;
  const expandedSourceKey = currentWorkspaceID;
  const exampleCollectionID = createMemo(() => currentWorkspace()?.exampleCollectionID);
  // Without a saved state, the explorer opens with the example collection expanded.
  const initialExpanded = () => {
    const workspaceID = currentWorkspaceID();

    if (!workspaceID) {
      return [] as string[];
    }

    const collectionID = exampleCollectionID();

    return readExplorerStateCookie()[workspaceID] ?? (collectionID ? [collectionID] : []);
  };
  const [changedExpanded, setChangedExpanded] = createSignal<string[]>();
  const [showHiddenChoice, setShowHiddenChoice] = createSignal<boolean>();
  // A cookie for each user, so the server renders it and other sign-ins keep their own.
  const showHiddenCookie = () => `${SHOW_HIDDEN_COOKIE_PREFIX}${currentSession()?.user.id ?? ""}`;
  // Not a memo: server memos compute once, maybe before the session that names the cookie loads.
  const showHidden = () => showHiddenChoice() ?? readCookie(showHiddenCookie()) === "1";
  // Hidden, .Trash counts as collapsed, so its list doesn't load.
  const trash = createExplorerTrash(() => {
    return showHidden() ? (changedExpanded() ?? initialExpanded()) : [];
  });
  const setShowHidden = (show: boolean) => {
    setShowHiddenChoice(show);
    document.cookie = `${showHiddenCookie()}=${show ? "1" : "0"}; path=/; max-age=31536000; SameSite=Lax`;
  };
  const persistExpanded = (expanded: string[]) => {
    setChangedExpanded(expanded);

    if (typeof document === "undefined") {
      return;
    }

    const workspaceID = currentWorkspaceID();

    if (!workspaceID) {
      return;
    }

    const nextExpandedState = readExplorerStateCookie();

    // An empty state is kept, so collapsed collections don't expand again.
    // Built-ins and trash rows stay expanded only until a reload.
    nextExpandedState[workspaceID] = expanded.filter((id) => {
      return !id.startsWith(TRASH_ID_PREFIX) && !content.collections.isHidden({ collectionID: id });
    });

    // A year, so it outlasts browser restarts, unlike a session cookie.
    document.cookie = `${EXPLORER_STATE_COOKIE}=${encodeURIComponent(
      JSON.stringify(nextExpandedState)
    )}; path=/; max-age=31536000; SameSite=Lax`;
  };
  // Clicks, marquees and ranges select only within the group they start in.
  const getSelectionGroup = (id: string) => {
    if (trash.getItem(id)) return "trash";
    // Each built-in is selected alone, as none shares an action with content or each other.
    if (content.collections.isBuiltIn({ collectionID: id })) return `built-in:${id}`;

    return publishing.getCollectionOverlay(id) ||
      publishing.getPendingCollectionOverlay(id) ||
      publishing.getEntryOverlay(id) ||
      publishing.getPendingEntryOverlay(id)
      ? "removed"
      : "normal";
  };
  const levelIDs = createMemo(() => {
    return {
      ...content.collections.getIDs(),
      ...Object.fromEntries(
        publishing.getCollectionOverlays().map((collection) => [collection.collectionID, true])
      ),
      ...Object.fromEntries(
        [...content.pendingPublishingCollectionOverlays().keys()].map((collectionID) => [
          collectionID,
          true
        ])
      ),
      ...Object.fromEntries(
        Object.keys(trash.tree()).flatMap((id) => (trash.getItem(id) ? [[id, true]] : []))
      )
    };
  });
  const tree = createMemo<TreeMap>(() => {
    const workingTree = content.tree.getMap();
    const nextTree = Object.fromEntries(
      Object.entries(workingTree).map(([levelID, level]) => {
        const collectionID = levelID === TREE_ROOT_ID ? null : levelID;
        const collectionOverlays = publishing.getCollectionOverlaysInParent(collectionID);
        const pendingCollectionOverlays =
          publishing.getPendingCollectionOverlaysInParent(collectionID);
        const entryOverlays = publishing.getEntryOverlaysInCollection(collectionID);
        const pendingEntryOverlays = publishing.getPendingEntryOverlaysInCollection(collectionID);
        const workingEntries = level.items.flatMap((entryID) => {
          const entry = content.entries.get({ entryID });

          return entry ? [entry] : [];
        });
        const items = sortExplorerEntryIDs({
          entryOverlays,
          pendingEntryOverlays,
          workingEntries
        });
        const levels = sortExplorerCollectionIDs({
          collectionOverlays,
          pendingCollectionOverlays,
          workingCollectionIDs: level.levels
        });

        return [levelID, { items, levels }];
      })
    );

    for (const collection of publishing.getCollectionOverlays()) {
      const collectionOverlays = publishing.getCollectionOverlaysInParent(collection.collectionID);
      const entryOverlays = publishing.getEntryOverlaysInCollection(collection.collectionID);
      const pendingEntryOverlays = publishing.getPendingEntryOverlaysInCollection(
        collection.collectionID
      );

      nextTree[collection.collectionID] = {
        items: sortExplorerEntryIDs({
          entryOverlays,
          pendingEntryOverlays,
          workingEntries: []
        }),
        levels: sortExplorerCollectionIDs({
          collectionOverlays,
          workingCollectionIDs: []
        })
      };
    }

    for (const collection of content.pendingPublishingCollectionOverlays().values()) {
      const collectionOverlays = publishing.getCollectionOverlaysInParent(collection.collectionID);
      const pendingCollectionOverlays = publishing.getPendingCollectionOverlaysInParent(
        collection.collectionID
      );
      const entryOverlays = publishing.getEntryOverlaysInCollection(collection.collectionID);
      const pendingEntryOverlays = publishing.getPendingEntryOverlaysInCollection(
        collection.collectionID
      );

      nextTree[collection.collectionID] = {
        items: sortExplorerEntryIDs({
          entryOverlays,
          pendingEntryOverlays,
          workingEntries: []
        }),
        levels: sortExplorerCollectionIDs({
          collectionOverlays,
          pendingCollectionOverlays,
          workingCollectionIDs: []
        })
      };
    }

    const root = nextTree[TREE_ROOT_ID];

    // Hidden built-ins leave the tree too, so keyboard moves and selection skip them.
    if (root && !showHidden()) {
      nextTree[TREE_ROOT_ID] = {
        ...root,
        levels: root.levels.filter((id) => !content.collections.isBuiltIn({ collectionID: id }))
      };
    }

    return { ...nextTree, ...trash.tree() };
  });

  createEffect(on(showHiddenCookie, () => setShowHiddenChoice(undefined), { defer: true }));
  createEffect(on(currentWorkspaceID, () => setChangedExpanded(undefined), { defer: true }));

  return (
    <TreeProvider
      tree={tree}
      levelIDs={levelIDs}
      initialExpanded={initialExpanded}
      expandedSourceKey={expandedSourceKey}
      persistExpandedReady={() => !content.loading() && !publishing.explorerOverlayLoading()}
      onExpandedChange={persistExpanded}
      getSelectionGroup={getSelectionGroup}
    >
      <ExplorerViewContext.Provider value={{ showHidden, setShowHidden }}>
        <ExplorerTrashProvider trash={trash}>{props.children}</ExplorerTrashProvider>
      </ExplorerViewContext.Provider>
    </TreeProvider>
  );
};
const useExplorer = useTree;
const useExplorerView = () => useContext(ExplorerViewContext)!;

export { ExplorerProvider, useExplorer, useExplorerView };
