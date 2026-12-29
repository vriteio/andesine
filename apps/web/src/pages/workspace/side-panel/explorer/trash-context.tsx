import { type TreeMap } from "@andesine/components/tree";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { captureEvent } from "#web/lib/analytics";
import { client } from "#web/lib/api";
import { trashQuery, type TrashItem } from "#web/lib/data";
import { createAsync, revalidate, useNavigate, useParams, useSearchParams } from "@solidjs/router";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  type ParentComponent,
  on,
  useContext
} from "solid-js";
import { withWorkspacePanelParams } from "../../panel-navigation";

interface ExplorerTrash {
  collectionID: Accessor<string | undefined>;
  tree: Accessor<TreeMap>;
  loaded: Accessor<boolean>;
  pending: Accessor<boolean>;
  deleting: Accessor<TrashItem[] | null>;
  getItem(treeID: string): TrashItem | undefined;
  /** The selected trash items when the item is one of them, or the item alone. */
  getTargets(item: TrashItem, selection: string[]): TrashItem[];
  open(item: TrashItem): void;
  restore(items: TrashItem[]): void;
  requestDelete(items: TrashItem[] | null): void;
  confirmDelete(): void;
}

interface TrashActions {
  pending: Accessor<boolean>;
  restore(items: TrashItem[]): Promise<void>;
  remove(items: TrashItem[]): Promise<void>;
}
interface ExplorerTrashProviderProps {
  trash: ExplorerTrash;
}

const TRASH_ID_PREFIX = "trash:";
const PUBLISHED_TRASH_REASON = "A published version still has it. Publish the delete first.";
const ExplorerTrashContext = createContext<ExplorerTrash>();

const TRASH_CHANGE_ACTIONS = new Set([
  "entry:delete",
  "entry:restore",
  "collection:delete",
  "collection:restore"
]);

/** Deletes, restores and permanent deletes, also from other tabs, change the trash. */
const isTrashChange = (action: string) => TRASH_CHANGE_ACTIONS.has(action);
const toTrashTreeID = (id: string) => `${TRASH_ID_PREFIX}${id}`;
/** Restores and deletes trash items, for the explorer and the deleted entry's toolbar. */
const useTrashActions = (): TrashActions => {
  const { workspaceID } = useWorkspace();
  const notify = useNotify();
  const navigate = useNavigate();
  const params = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const [pending, setPending] = createSignal(false);
  // The open deleted entry is a target, or was deleted with one.
  const isOpen = async (targets: TrashItem[]) => {
    if (!searchParams.trash || !params.slug) return false;

    const items = new Map((await trashQuery(workspaceID())).map((item) => [item.id, item]));
    const targetIDs = new Set(targets.map(({ id }) => id));
    let item = items.get(params.slug);

    while (item && !targetIDs.has(item.id)) {
      item = item.parentID ? items.get(item.parentID) : undefined;
    }

    return Boolean(item);
  };
  const run = async (request: () => Promise<unknown>, fallbackError: string) => {
    setPending(true);

    try {
      await request();
    } catch (error) {
      notify({ type: "error", text: error instanceof Error ? error.message : fallbackError });
    } finally {
      setPending(false);
      await revalidate(trashQuery.key);
    }
  };

  return {
    pending,
    restore: (targets) => {
      return run(async () => {
        const open = await isOpen(targets);

        await client.trash.restore({
          ids: targets.map(({ id }) => id),
          confirmedDataLoss: true
        });

        // An open deleted entry opens again as a working one.
        if (open) {
          navigate(withWorkspacePanelParams(`/${workspaceID()}/${params.slug}`, searchParams));
        }
      }, "Failed to restore");
    },
    remove: (targets) => {
      return run(async () => {
        const open = await isOpen(targets);

        await client.trash.delete({ ids: targets.map(({ id }) => id) });

        if (open) navigate(withWorkspacePanelParams(`/${workspaceID()}`, searchParams));
      }, "Failed to delete");
    }
  };
};
/** Trash items load only while .Trash is expanded, as tree levels under it. */
const createExplorerTrash = (expanded: Accessor<string[]>): ExplorerTrash => {
  const { content, subscribeToUpdates, workspaceID } = useWorkspace();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const actions = useTrashActions();
  const [deleting, setDeleting] = createSignal<TrashItem[] | null>(null);
  const collectionID = createMemo(() => content.collections.getBuiltInID({ name: ".Trash" }));
  const opened = createMemo(() => {
    const id = collectionID();

    return Boolean(id && expanded().includes(id));
  });
  const fetchedItems = createAsync(async () => (opened() ? trashQuery(workspaceID()) : undefined));
  // The last value, so a load doesn't suspend the page.
  const items = () => fetchedItems.latest;
  const itemsByTreeID = createMemo(() => {
    return new Map((items() ?? []).map((item) => [toTrashTreeID(item.id), item]));
  });
  const tree = createMemo<TreeMap>(() => {
    const trashID = collectionID();

    if (!trashID) return {};

    const map: TreeMap = { [trashID]: { levels: [], items: [] } };

    for (const item of items() ?? []) {
      const parentID = item.parentID ? toTrashTreeID(item.parentID) : trashID;
      const treeID = toTrashTreeID(item.id);

      map[parentID] ??= { levels: [], items: [] };

      if (item.kind === "collection") {
        map[treeID] ??= { levels: [], items: [] };
        map[parentID].levels.push(treeID);
      } else {
        map[parentID].items.push(treeID);
      }
    }

    return map;
  });
  const confirmDelete = () => {
    const targets = deleting();

    if (targets) void actions.remove(targets).then(() => setDeleting(null));
  };
  const unsubscribe = subscribeToUpdates((event) => {
    if (isTrashChange(event.action) && opened()) void revalidate(trashQuery.key);
  });

  createEffect(
    on(opened, (isOpened, wasOpened) => {
      if (isOpened && wasOpened === false) captureEvent("trash_opened");
    })
  );
  onCleanup(unsubscribe);

  return {
    collectionID,
    tree,
    loaded: () => items() !== undefined,
    pending: actions.pending,
    deleting,
    getItem: (treeID) => itemsByTreeID().get(treeID),
    getTargets: (item, selection) => {
      const selected = selection.flatMap((id) => itemsByTreeID().get(id) ?? []);
      const includesItem = selected.some(({ id }) => id === item.id);

      return includesItem && selected.length > 1 ? selected : [item];
    },
    open: (item) => {
      navigate(withWorkspacePanelParams(`/${workspaceID()}/${item.id}?trash=1`, searchParams));
    },
    restore: (targets) => {
      void actions.restore(targets);
    },
    requestDelete: setDeleting,
    confirmDelete
  };
};
const ExplorerTrashProvider: ParentComponent<ExplorerTrashProviderProps> = (props) => {
  return (
    <ExplorerTrashContext.Provider value={props.trash}>
      {props.children}
    </ExplorerTrashContext.Provider>
  );
};
const useExplorerTrash = () => useContext(ExplorerTrashContext)!;

export {
  PUBLISHED_TRASH_REASON,
  TRASH_ID_PREFIX,
  createExplorerTrash,
  isTrashChange,
  ExplorerTrashProvider,
  toTrashTreeID,
  useExplorerTrash,
  useTrashActions
};
