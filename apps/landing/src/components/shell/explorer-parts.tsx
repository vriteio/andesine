import { getRootMenu, useMenuActions } from "./explorer-menus";
import { ExplorerItemMenu } from "@andesine/web/landing";
import { type Card, DropdownMenu, IconButton } from "@andesine/components";
import { type Component, type ComponentProps, createSignal, onMount, Show } from "solid-js";
import clsx from "clsx";

interface HeaderMenuProps {
  // On the draft editor, which shows that drafts stay in this browser.
  draft: boolean;
}

const MENU_CARD_PROPS = { "class": "w-52", "data-tree-interaction": "" } as Partial<
  ComponentProps<typeof Card>
>;
// Sub-menus fit the feature overviews, which are wider than the menu.
const SUB_MENU_CARD_PROPS = { "data-tree-interaction": "" } as Partial<ComponentProps<typeof Card>>;
// Mounted on the client only, as the dropdown's markup differs from the prerendered page.
const ItemMenu: Component<ComponentProps<typeof ExplorerItemMenu>> = (props) => {
  const [mounted, setMounted] = createSignal(false);

  onMount(() => setMounted(true));

  return (
    <Show when={mounted()}>
      <ExplorerItemMenu subMenuCardProps={SUB_MENU_CARD_PROPS} {...props} />
    </Show>
  );
};
// As the app's `explorer-sync-status-indicator.tsx`; drafts stay in this browser until sign-up.
const DraftsStatus: Component = () => (
  <div class="flex items-center gap-1 rounded-md border border-base-200 bg-base-50 px-1.5 py-0.5 text-xs">
    <div class="i-lucide:hard-drive h-3.5 w-3.5 text-base-500" />
    <span class="max-w-28 truncate text-base-500">Saved locally</span>
  </div>
);
// Inside `TreeProvider`, as its actions rename new collections.
const HeaderMenu: Component<HeaderMenuProps> = (props) => {
  const [mounted, setMounted] = createSignal(false);
  const [menuOpened, setMenuOpened] = createSignal(false);
  const [openedOnContextMenu, setOpenedOnContextMenu] = createSignal(false);
  const actions = useMenuActions();

  onMount(() => setMounted(true));

  return (
    <>
      {/* As the app, the status gives way to the menu's button on hover. */}
      <div
        class={clsx(
          "media-mouse:group-hover/explorer-header:opacity-0",
          menuOpened() && !openedOnContextMenu() && "opacity-0"
        )}
      >
        <Show when={props.draft}>
          <DraftsStatus />
        </Show>
      </div>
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
            onContextMenuChange={setOpenedOnContextMenu}
            trigger={(trigger) => (
              <div
                class={clsx(
                  (!trigger.opened || trigger.contextMenu) &&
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
    </>
  );
};

export { HeaderMenu, ItemMenu, SUB_MENU_CARD_PROPS };
