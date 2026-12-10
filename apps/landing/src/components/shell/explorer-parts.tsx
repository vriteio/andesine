import { getRootMenu, useMenuActions } from "./explorer-menus";
import { ExplorerItemMenu } from "@andesine/web/landing";
import { type Card, DropdownMenu, IconButton } from "@andesine/components";
import { type Component, type ComponentProps, createSignal, onMount, Show } from "solid-js";
import clsx from "clsx";

const MENU_CARD_PROPS = { "class": "w-52", "data-tree-interaction": "" } as Partial<
  ComponentProps<typeof Card>
>;
// Mounted on the client only, as the dropdown's markup differs from the prerendered page.
const ItemMenu: Component<ComponentProps<typeof ExplorerItemMenu>> = (props) => {
  const [mounted, setMounted] = createSignal(false);

  onMount(() => setMounted(true));

  return (
    <Show when={mounted()}>
      <ExplorerItemMenu {...props} />
    </Show>
  );
};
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

export { HeaderMenu, ItemMenu };
