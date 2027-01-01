import { type Card, DropdownMenu, IconButton, Tooltip } from "@andesine/components";
import clsx from "clsx";
import { type Component, type ComponentProps, type ParentComponent, Show } from "solid-js";
import type { ExplorerItemSwipe } from "./use-explorer-item-swipe";

interface ExplorerDropLineProps {
  edge: string;
}

interface ExplorerItemRowProps {
  kind: "entry" | "collection";
  swipe: ExplorerItemSwipe;
  topLevel?: boolean;
  /** The edge where a dragged item drops: "top", or any other for the bottom. */
  dropEdge?: string | null;
}

interface ExplorerItemMenuProps {
  title: string;
  items: ComponentProps<typeof DropdownMenu>["items"];
  swipe: ExplorerItemSwipe;
  menuOpened: boolean;
  setMenuOpened(opened: boolean): void;
  /** Keeps the trigger's space, so a status icon can show in it. */
  pinned?: boolean;
  /** Hides the trigger, e.g. while several items are selected. */
  hidden?: boolean;
  /** Extra classes for the trigger or the space left for it. */
  class?: string;
  /** The sub-menus' card props; the menu's fixed-width card by default. */
  subMenuCardProps?: ComponentProps<typeof DropdownMenu>["subMenuCardProps"];
  /** Keeps the trigger visible, e.g. while a sibling menu is open. */
  locked?: boolean;
  /** Set to false for a menu beside the item's main one. */
  opensOnContextMenu?: boolean;
  /** The trigger's icon and accessible label; the options menu by default. */
  icon?: string;
  label?: string;
}

interface ExplorerHeaderMenuProps {
  items: ComponentProps<typeof DropdownMenu>["items"];
  icon: string;
  label: string;
  opened: boolean;
  setOpened(opened: boolean): void;
  onContextMenuChange?(contextMenu: boolean): void;
  /** Set to false for a menu beside the main one. */
  opensOnContextMenu?: boolean;
  /** Keeps the trigger visible, e.g. while a sibling menu is open. */
  locked?: boolean;
}
interface ExplorerOpenedIndicatorProps {
  icon: string;
  /** Shows the menu trigger in its place on hover. */
  hideOnHover?: boolean;
}

interface ExplorerItemIconProps {
  icon: string;
  highlighted?: boolean;
}

interface ExplorerIconBadgeProps {
  label: string;
  icon: string;
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right";
}

interface ExplorerDropHighlightProps {
  topLevel?: boolean;
}

const MENU_CARD_PROPS = { "class": "w-52", "data-tree-interaction": "" } as Partial<
  ComponentProps<typeof Card>
>;
// The ghost hover matches the side panel's gray, as in the workspace menu.
const ICON_BUTTON_HOVER = "@hover:bg-base-200 focus-visible:bg-base-200";
const BADGE_POSITIONS = {
  "top-left": "-top-0.5 -left-0.5",
  "top-right": "-top-0.5 -right-0.5",
  "bottom-left": "-bottom-0.5 -left-0.5",
  "bottom-right": "-bottom-0.5 -right-0.5"
};

const ExplorerDropLine: Component<ExplorerDropLineProps> = (props) => (
  <div
    class={clsx(
      "pointer-events-none absolute z-10 flex h-2.5px w-full items-center justify-center rounded-full bg-gradient-to-tr shadow-[0_0_8px_0] shadow-tertiary",
      props.edge === "top" ? "-top-[1.25px]" : "-bottom-[1.25px]"
    )}
  >
    <div class="absolute -left-1 flex h-2.25 w-2.25 items-center justify-center rounded-full bg-gradient-to-tr">
      <div class="h-1 w-1 rounded-full bg-base-50 md:bg-base-100" />
    </div>
  </div>
);
// An item's row: it moves with the swipe that reveals its menu, and shows where a drop lands.
const ExplorerItemRow: ParentComponent<ExplorerItemRowProps> = (props) => (
  <div
    class={clsx(
      "relative flex min-h-7.5",
      // Clips the content swiped past the row's start, as the hover shade's corners.
      props.swipe.swiping() && "overflow-hidden",
      props.swipe.swiping() && props.topLevel && "rounded-l-lg"
    )}
  >
    <Show when={props.swipe.swiping()}>
      <div class="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-base-50 to-transparent" />
    </Show>
    <div
      {...props.swipe.gestureProps}
      class={clsx(
        "relative flex w-full touch-pan-y",
        !props.swipe.swiping() && "transition-transform"
      )}
      data-explorer-item={props.kind}
      style={{ transform: `translateX(-${props.swipe.offset()}px)` }}
    >
      {props.children}
    </div>
    <Show when={props.dropEdge} keyed>
      {(edge) => <ExplorerDropLine edge={edge} />}
    </Show>
  </div>
);
// The menu trigger shows on hover with a mouse, and dimmed or swiped in on touch.
const ExplorerItemMenu: Component<ExplorerItemMenuProps> = (props) => (
  <DropdownMenu
    title={props.title}
    cardProps={MENU_CARD_PROPS}
    subMenuCardProps={props.subMenuCardProps}
    opened={props.menuOpened}
    opensOnContextMenu={props.opensOnContextMenu}
    mobileSheetDragFromContent={false}
    portal={false}
    setOpened={props.setMenuOpened}
    onClick={(event) => event.stopPropagation()}
    items={props.items}
    trigger={() => (
      <Show when={!props.hidden} fallback={<div class={clsx("shrink-0", props.class)} />}>
        <div
          data-explorer-menu-trigger
          class={clsx(
            "shrink-0",
            props.class,
            props.swipe.swiping() && "flex",
            !props.swipe.swiping() &&
              !props.menuOpened &&
              !props.locked &&
              (props.pinned
                ? "opacity-20 media-mouse:opacity-0 media-mouse:group-hover:opacity-100"
                : "opacity-20 media-mouse:hidden media-mouse:group-hover:flex media-mouse:group-hover:opacity-100"),
            !props.swipe.swiping() && "transition-transform"
          )}
          style={{
            opacity: props.swipe.swiping() ? `${0.2 + props.swipe.progress() * 0.8}` : undefined,
            transform: `translateX(${props.swipe.offset()}px)`
          }}
        >
          <IconButton
            aria-label={props.label ?? `${props.title} options`}
            icon={props.icon ?? "i-lucide:ellipsis-vertical"}
            class={clsx("h-7 w-7", ICON_BUTTON_HOVER)}
            iconProps={{ class: "h-4.5 w-4.5" }}
            variant="ghost"
          />
        </div>
      </Show>
    )}
  />
);
// The explorer header's menu trigger shows on hover with a mouse, and dimmed on touch.
const ExplorerHeaderMenu: Component<ExplorerHeaderMenuProps> = (props) => (
  <DropdownMenu
    title="Explorer"
    cardProps={MENU_CARD_PROPS}
    items={props.items}
    mobileSheetDragFromContent={false}
    opened={props.opened}
    opensOnContextMenu={props.opensOnContextMenu}
    portal={false}
    setOpened={props.setOpened}
    onContextMenuChange={props.onContextMenuChange}
    trigger={(trigger) => (
      <div
        class={clsx(
          (!trigger.opened || trigger.contextMenu) &&
            !props.locked &&
            "opacity-20 media-mouse:opacity-0 media-mouse:group-hover/explorer-header:opacity-100 md:relative"
        )}
      >
        <IconButton
          icon={props.icon}
          variant="ghost"
          class={ICON_BUTTON_HOVER}
          aria-label={props.label}
        />
      </div>
    )}
  />
);
// Marks the open item where its menu trigger shows on hover.
const ExplorerOpenedIndicator: Component<ExplorerOpenedIndicatorProps> = (props) => (
  <div
    class={clsx(
      "absolute right-0 top-0.25 hidden h-7 w-7 items-center justify-center media-mouse:flex",
      props.hideOnHover && "media-mouse:group-hover:hidden"
    )}
  >
    <div
      class={clsx(
        "h-3.5 w-3.5 bg-gradient-to-tr from-secondary via-primary to-secondary",
        props.icon
      )}
    />
  </div>
);
const ExplorerItemIcon: ParentComponent<ExplorerItemIconProps> = (props) => (
  <div class="relative flex h-full w-full items-center justify-center">
    <div
      class={clsx(
        "h-5 w-5 text-base-400 transition-transform group-data-[awaits-tap]:bg-gradient-to-tr",
        props.icon,
        props.highlighted && "bg-gradient-to-tr"
      )}
    />
    {props.children}
  </div>
);
// A small status icon on a corner of the item's icon.
const ExplorerIconBadge: Component<ExplorerIconBadgeProps> = (props) => (
  <Tooltip
    content={props.label}
    placement="right"
    wrapperClass={clsx("absolute h-3 w-3", BADGE_POSITIONS[props.position])}
    fixed
  >
    <div class="flex h-3 w-3 items-center justify-center rounded-full bg-base-100/80">
      <div class={props.icon} />
    </div>
  </Tooltip>
);
// The background of an expanded, empty collection while an item is dragged over it.
const ExplorerDropHighlight: Component<ExplorerDropHighlightProps> = (props) => (
  <div
    class={clsx(
      "absolute inset-0 -z-10 rounded-r-lg bg-gradient-to-r from-secondary via-primary to-transparent opacity-10 dark:opacity-20",
      props.topLevel && "rounded-l-lg"
    )}
  />
);

export {
  ExplorerDropHighlight,
  ExplorerHeaderMenu,
  ExplorerIconBadge,
  ExplorerItemIcon,
  ExplorerItemMenu,
  ExplorerItemRow,
  ExplorerOpenedIndicator
};
