import { Button, IconButton } from "@andesine/components";
import clsx from "clsx";
import { type Component, Show } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { type Collection } from "#web/lib/api";
import { ItemBadge, ParentBreadcrumbs } from "./breadcrumbs";
import { ProfileMenu } from "./profile-menu";
import { setRevealedItem } from "./side-panel/explorer/explorer-view";
import { createRevealingTree } from "./side-panel/explorer/item-menu-tree";
import { useCollectionMenu } from "./side-panel/explorer/use-collection-menu";
import { useEntryMenu } from "./side-panel/explorer/use-entry-menu";

interface BreadcrumbProps {
  label: string;
  path?: string;
  onClick?(): void;
}
interface ItemBreadcrumbProps {
  id: string;
  label: string;
  onClick?(): void;
}
interface ParentCollectionsProps {
  collections: Collection[];
}

const Breadcrumb: Component<BreadcrumbProps> = (props) => {
  const interactive = () => Boolean(props.path || props.onClick);

  return (
    <Button
      variant="ghost"
      hover={false}
      link={props.path}
      onClick={props.onClick}
      badge={!interactive()}
      class={clsx(
        "text-sm p-0.5 m-0.5 max-w-64 truncate",
        interactive() && "underline-offset-2 @hover:underline"
      )}
      title={props.label}
    >
      {props.label}
    </Button>
  );
};
const WorkspaceBreadcrumb: Component = () => {
  const { currentWorkspace } = useWorkspace();

  return (
    <ProfileMenu
      class="shrink-0"
      placement="bottom-start"
      trigger={() => (
        <Show
          when={currentWorkspace()?.logo}
          fallback={<IconButton icon="i-lucide:hexagon" variant="ghost" aria-label="Account" />}
        >
          {(logo) => (
            <Button
              variant="ghost"
              class="flex h-7 w-7 items-center justify-center p-0"
              aria-label="Account"
            >
              <img src={logo()} alt="" class="h-4 w-4 rounded object-contain" />
            </Button>
          )}
        </Show>
      )}
    />
  );
};
const EntryBreadcrumb: Component<ItemBreadcrumbProps> = (props) => {
  const menu = useEntryMenu(props.id, createRevealingTree(props.id));

  return (
    <ItemBadge
      label={props.label}
      icon="i-lucide:file"
      menu={menu}
      onClick={props.onClick ?? (() => setRevealedItem({ id: props.id }))}
    />
  );
};
const CollectionBreadcrumb: Component<ItemBreadcrumbProps> = (props) => {
  const menu = useCollectionMenu(props.id, createRevealingTree(props.id));

  return (
    <ItemBadge
      label={props.label}
      icon="i-lucide:folder"
      menu={menu}
      onClick={() => setRevealedItem({ id: props.id })}
    />
  );
};
const ParentCollections: Component<ParentCollectionsProps> = (props) => {
  const parent = () => props.collections[props.collections.length - 1];

  return (
    <ParentBreadcrumbs collections={props.collections} reveal={(id) => setRevealedItem({ id })}>
      <Show when={parent().id} keyed>
        {(id) => <CollectionBreadcrumb id={id} label={parent().name} />}
      </Show>
    </ParentBreadcrumbs>
  );
};

export {
  Breadcrumb,
  CollectionBreadcrumb,
  EntryBreadcrumb,
  ParentCollections,
  WorkspaceBreadcrumb
};
