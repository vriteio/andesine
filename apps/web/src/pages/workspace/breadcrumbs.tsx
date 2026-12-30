import {
  Button,
  DropdownArea,
  DropdownMenu,
  IconButton,
  type MenuItem,
  Tooltip
} from "@andesine/components";
import clsx from "clsx";
import { type Component, type ComponentProps, type ParentComponent, Show } from "solid-js";

interface ItemMenu {
  subMenuCardProps?: ComponentProps<typeof DropdownMenu>["subMenuCardProps"];
  dropdownOptions(): ComponentProps<typeof DropdownMenu>["items"];
  menuOpened(): boolean;
  setMenuOpened(opened: boolean): void;
}
interface ItemBadgeProps {
  label: string;
  icon: string;
  menu?: ItemMenu;
  link?: string;
  onClick?(): void;
}
interface ParentsTriggerProps {
  opened?: boolean;
}
interface ParentBreadcrumbsProps {
  collections: Array<{ id: string; name: string }>;
  /** Shows only the menu's button, e.g. in prerendered pages, where the menu's markup differs. */
  menuDisabled?: boolean;
  reveal(collectionID: string): void;
}

const BreadcrumbSeparator: Component = () => (
  <span class="flex h-4 w-2 shrink-0 items-center justify-center text-base-200">/</span>
);
/** Its colors and underline match the editor's links. */
const ItemBadge: Component<ItemBadgeProps> = (props) => (
  <DropdownArea>
    <Button
      variant="ghost"
      class="group/item flex h-7 min-w-0 max-w-64 items-center gap-1 px-1.5"
      title={props.label}
      link={props.link}
      onClick={() => props.onClick?.()}
    >
      <span
        class={clsx(
          "h-4 w-4 shrink-0",
          props.icon,
          props.menu?.menuOpened()
            ? "bg-gradient-to-tr"
            : "text-base-400 group-hover/item:text-base-500"
        )}
      />
      <span
        class={clsx(
          "truncate text-base-900 underline decoration-[0.1rem]",
          props.menu?.menuOpened()
            ? "decoration-tertiary/20 dark:decoration-tertiary/40"
            : "decoration-base-300 group-hover/item:decoration-base-400"
        )}
      >
        {props.label}
      </span>
    </Button>
    <Show when={props.menu}>
      {(menu) => (
        <DropdownMenu
          class="absolute"
          title={props.label}
          cardProps={{ class: "w-52" }}
          subMenuCardProps={menu().subMenuCardProps}
          items={menu().dropdownOptions()}
          opened={menu().menuOpened()}
          setOpened={menu().setMenuOpened}
        />
      )}
    </Show>
  </DropdownArea>
);
const ParentsTrigger: Component<ParentsTriggerProps> = (props) => (
  <Tooltip content="Parent collections" placement="bottom" fixed enabled={!props.opened}>
    <IconButton
      icon="i-lucide:ellipsis"
      variant="ghost"
      text="soft"
      aria-label="Parent collections"
    />
  </Tooltip>
);
/** The direct parent as `children`, if it fits, after a menu with all parents. */
const ParentBreadcrumbs: ParentComponent<ParentBreadcrumbsProps> = (props) => {
  const menuItems = (): MenuItem[] => [
    { type: "header", label: "Parent collections" },
    ...props.collections.map(({ id, name }) => ({
      label: name,
      icon: () => <div class="i-material-symbols:folder-rounded h-full w-full text-base-400" />,
      onClick: () => props.reveal(id)
    }))
  ];

  return (
    <>
      <span
        class={clsx(
          "flex shrink-0 items-center",
          props.collections.length === 1 && "@sm/breadcrumbs:hidden"
        )}
      >
        <BreadcrumbSeparator />
        <Show when={!props.menuDisabled} fallback={<ParentsTrigger />}>
          <DropdownMenu
            title="Parent collections"
            placement="bottom-start"
            cardProps={{ class: "w-52" }}
            items={menuItems()}
            trigger={ParentsTrigger}
          />
        </Show>
      </span>
      <span class="hidden min-w-0 shrink-3 items-center @sm/breadcrumbs:flex">
        <BreadcrumbSeparator />
        {props.children}
      </span>
    </>
  );
};

export { BreadcrumbSeparator, ItemBadge, ParentBreadcrumbs };
