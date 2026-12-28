import {
  type Card,
  DropdownArea,
  DropdownMenu,
  IconButton,
  type MenuItem
} from "@andesine/components";
import { TreeItem, TreeLevel, useTree } from "@andesine/components/tree";
import { ActionConfirmationDialog } from "#web/components/action-confirmation-dialog";
import { type TrashItem } from "#web/lib/data";
import { useParams, useSearchParams } from "@solidjs/router";
import clsx from "clsx";
import {
  type Component,
  type ComponentProps,
  createEffect,
  createSignal,
  type JSX,
  on,
  Show
} from "solid-js";
import { EXPLORER_GESTURE_PROPS } from "./explorer-dnd";
import { ExplorerOpenedIndicator } from "./explorer-item-parts";
import { PUBLISHED_TRASH_REASON, toTrashTreeID, useExplorerTrash } from "./trash-context";

interface TrashItemProps {
  item: TrashItem;
}
interface TrashRowProps extends TrashItemProps {
  icon: string;
  /** Whether the item is open, shown like an open entry's indicator. */
  opened?: boolean;
  onClick(): void;
  children?: JSX.Element;
}
interface TrashNodeProps {
  treeID: string;
}

const getDeletedLabel = (item: TrashItem) => {
  return `Deleted ${new Date(item.deletedAt).toLocaleDateString()} from ${item.path}`;
};

const TrashRow: Component<TrashRowProps> = (props) => {
  const trash = useExplorerTrash();
  const [{ isSelected, selection }, { setSelection }] = useTree();
  const [menuOpened, setMenuOpened] = createSignal(false);
  const treeID = () => toTrashTreeID(props.item.id);
  const options = (): MenuItem[][] => {
    const targets = trash.getTargets(props.item, selection());
    const count = targets.length;
    const published = targets.some((target) => target.published);

    return [
      [
        {
          label: count > 1 ? `Restore ${count} items` : "Restore",
          icon: "i-lucide:undo-2",
          disabled: trash.pending(),
          onClick: () => trash.restore(targets)
        },
        {
          label: count > 1 ? `Delete ${count} items permanently` : "Delete permanently",
          icon: "i-lucide:trash-2",
          color: "danger",
          disabled: published ? PUBLISHED_TRASH_REASON : trash.pending(),
          onClick: () => trash.requestDelete(targets)
        }
      ]
    ];
  };

  createEffect(
    on(menuOpened, (opened) => {
      if (!opened || selection().includes(treeID())) return;

      setSelection([treeID()]);
    })
  );

  return (
    <DropdownArea {...EXPLORER_GESTURE_PROPS}>
      <div class="relative w-full" data-explorer-item={props.item.kind}>
        <TreeItem
          class="!overflow-visible text-row"
          id={treeID()}
          label={props.item.name}
          selectable
          keyboardMenu={options().flat()}
          onClick={props.onClick}
          onOpenMenu={() => setMenuOpened(true)}
          icon={
            <div
              class={clsx(
                "h-5 w-5 text-base-400",
                props.icon,
                isSelected(treeID()) && "bg-gradient-to-tr"
              )}
              title={getDeletedLabel(props.item)}
            />
          }
          actions={
            <>
              <DropdownMenu
                title={props.item.name}
                cardProps={
                  {
                    "class": "w-56",
                    "data-tree-interaction": ""
                  } as Partial<ComponentProps<typeof Card>>
                }
                items={options()}
                opened={menuOpened()}
                mobileSheetDragFromContent={false}
                portal={false}
                setOpened={setMenuOpened}
                onClick={(event) => event.stopPropagation()}
                trigger={() => (
                  <Show when={selection().length <= 1} fallback={<div />}>
                    <div
                      class={clsx(
                        "shrink-0",
                        !menuOpened() &&
                          (props.opened
                            ? "opacity-20 media-mouse:opacity-0 media-mouse:group-hover:opacity-100"
                            : "opacity-20 media-mouse:hidden media-mouse:group-hover:flex media-mouse:group-hover:opacity-100")
                      )}
                    >
                      <IconButton
                        data-explorer-menu-trigger
                        icon="i-lucide:ellipsis-vertical"
                        class="h-7 w-7"
                        iconProps={{ class: "h-4.5 w-4.5" }}
                        variant="ghost"
                      />
                    </div>
                  </Show>
                )}
              />
              <Show when={props.opened && !menuOpened()}>
                <ExplorerOpenedIndicator
                  icon="i-lucide:eye"
                  hideOnHover={selection().length <= 1}
                />
              </Show>
            </>
          }
        />
        {props.children}
      </div>
    </DropdownArea>
  );
};
const TrashEntry: Component<TrashItemProps> = (props) => {
  const trash = useExplorerTrash();
  const params = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const opened = () => params.slug === props.item.id && Boolean(searchParams.trash);

  return (
    <TrashRow
      item={props.item}
      icon="i-lucide:file-text"
      opened={opened()}
      onClick={() => trash.open(props.item)}
    />
  );
};
const TrashCollection: Component<TrashItemProps> = (props) => {
  const trash = useExplorerTrash();
  const [{ isExpanded }, { toggleExpanded }] = useTree();
  const treeID = () => toTrashTreeID(props.item.id);

  return (
    <TrashRow
      item={props.item}
      icon={
        isExpanded(treeID())
          ? "i-material-symbols:folder-open-rounded"
          : "i-material-symbols:folder-rounded"
      }
      onClick={() => toggleExpanded(treeID())}
    >
      <TreeLevel
        levelID={treeID()}
        tree={trash.tree}
        emptyMessage="Collection empty"
        renderLevel={(id) => <TrashNode treeID={id} />}
        renderItem={(id) => <TrashNode treeID={id} />}
      />
    </TrashRow>
  );
};
const TrashNode: Component<TrashNodeProps> = (props) => {
  const trash = useExplorerTrash();

  return (
    <Show when={trash.getItem(props.treeID)}>
      {(item) => (
        <Show when={item().kind === "collection"} fallback={<TrashEntry item={item()} />}>
          <TrashCollection item={item()} />
        </Show>
      )}
    </Show>
  );
};
const TrashDeleteDialog: Component = () => {
  const trash = useExplorerTrash();

  return (
    <ActionConfirmationDialog
      opened={Boolean(trash.deleting())}
      title="Delete permanently?"
      description={<>These items, and everything deleted with them, will be removed for good.</>}
      affected={(trash.deleting() ?? []).map((item) => ({
        id: item.id,
        icon: item.kind === "entry" ? "i-lucide:file-text" : "i-material-symbols:folder-rounded",
        label: item.name
      }))}
      warning="This can't be undone."
      action={{
        color: "danger",
        label: "Delete permanently",
        loading: trash.pending(),
        onClick: trash.confirmDelete
      }}
      onClose={() => trash.requestDelete(null)}
    />
  );
};

export { TrashDeleteDialog, TrashNode };
