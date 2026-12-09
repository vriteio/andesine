import { getRootMenu, useMenuActions } from "./explorer-menus";
import type { useExplorerItemSwipe } from "./explorer-swipe";
import { type Card, DropdownMenu, IconButton, type MenuItem } from "@andesine/components";
import { type Component, type ComponentProps, createSignal, onMount, Show } from "solid-js";
import clsx from "clsx";

interface ItemMenuProps {
  title: string;
  items: MenuItem[][];
  opened?: boolean;
  menuOpened: boolean;
  swipe: ExplorerItemSwipe;
  setMenuOpened(opened: boolean): void;
}

interface SwipeFadeProps {
  topLevel?: boolean;
}

interface DropLineProps {
  edge: "top" | "bottom" | null;
}

type ExplorerItemSwipe = ReturnType<typeof useExplorerItemSwipe>;

const MENU_CARD_PROPS = { "class": "w-52", "data-tree-interaction": "" } as Partial<
  ComponentProps<typeof Card>
>;
// Keeps the hover-only menu trigger of the app's items.
const ItemMenu: Component<ItemMenuProps> = (props) => {
  const [mounted, setMounted] = createSignal(false);

  onMount(() => setMounted(true));

  return (
    <Show when={mounted()}>
      <DropdownMenu
        title={props.title}
        cardProps={MENU_CARD_PROPS}
        opened={props.menuOpened}
        mobileSheetDragFromContent={false}
        portal={false}
        setOpened={props.setMenuOpened}
        onClick={(event) => event.stopPropagation()}
        items={props.items}
        trigger={() => (
          <div
            class={clsx(
              "shrink-0",
              props.swipe.swiping() && "flex",
              !props.swipe.swiping() &&
                !props.menuOpened &&
                (props.opened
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
              aria-label={`${props.title} options`}
              icon="i-lucide:ellipsis-vertical"
              class="h-7 w-7"
              iconProps={{ class: "h-4.5 w-4.5" }}
              variant="ghost"
            />
          </div>
        )}
      />
    </Show>
  );
};
// The app's edge fade over a swiped item.
const SwipeFade: Component<SwipeFadeProps> = (props) => (
  <div class="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-gray-50 to-transparent">
    <div
      class={clsx(
        "absolute inset-y-0 right-full w-screen bg-gray-50",
        !props.topLevel && "border-r border-gray-300"
      )}
    />
  </div>
);
const DropLine: Component<DropLineProps> = (props) => (
  <Show when={props.edge}>
    <div
      class={clsx(
        "pointer-events-none absolute z-10 flex h-2.5px w-full items-center justify-center rounded-full bg-gradient-to-tr shadow-[0_0_8px_0] shadow-tertiary",
        props.edge === "top" ? "-top-[1.25px]" : "-bottom-[1.25px]"
      )}
    >
      <div class="absolute -left-1 flex h-2.25 w-2.25 items-center justify-center rounded-full bg-gradient-to-tr">
        <div class="h-1 w-1 rounded-full bg-gray-50 md:bg-gray-100" />
      </div>
    </div>
  </Show>
);
// Inside `TreeProvider`, as its actions rename new collections.
const HeaderMenu: Component = () => {
  const [mounted, setMounted] = createSignal(false);
  const [menuOpened, setMenuOpened] = createSignal(false);
  const actions = useMenuActions();

  onMount(() => setMounted(true));

  return (
    <Show when={mounted()}>
      <div class="right-0 md:absolute">
        <DropdownMenu
          title="Explorer"
          cardProps={MENU_CARD_PROPS}
          items={getRootMenu(actions)}
          mobileSheetDragFromContent={false}
          opened={menuOpened()}
          portal={false}
          setOpened={setMenuOpened}
          trigger={() => (
            <div
              class={clsx(
                !menuOpened() &&
                  "opacity-20 media-mouse:opacity-0 media-mouse:group-hover/explorer-header:opacity-100 md:relative"
              )}
            >
              <IconButton
                aria-label="Explorer options"
                icon="i-lucide:ellipsis-vertical"
                variant="ghost"
              />
            </div>
          )}
        />
      </div>
    </Show>
  );
};

export { DropLine, HeaderMenu, ItemMenu, SwipeFade };
