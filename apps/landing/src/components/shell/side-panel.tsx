import { Explorer } from "./explorer";
import { revealedItem } from "./explorer-tree";
import { ShellProviders } from "./shell-providers";
import { signedIn } from "./auth";
import { openFeature, signIn } from "./feature-menu";
import {
  DEFAULT_SIDE_PANEL_WIDTH,
  HelpPanel,
  MobilePanelSheet,
  SidePanelFrame,
  VerticalResizeHandle
} from "@andesine/web/landing";
import { IconButton, Shortcut, Tooltip } from "@andesine/components";
import { type Component, createEffect, createSignal, For, onMount, Show, untrack } from "solid-js";
import clsx from "clsx";

interface MenuItem {
  label: string;
  icon: string;
  /** The side panel it shows. */
  panel?: Panel;
  shortcut?: string;
  /** Opens the search dialog, which handles `[data-search-trigger]` clicks. */
  search?: boolean;
  /** Shows the label beside the icon in the bottom navigation. */
  labeled?: boolean;
  onClick?(): void;
}

interface MenuProps {
  bottomNavigation?: boolean;
  vertical?: boolean;
  class?: string;
  openPanel?(panel: Panel): void;
}

interface PanelProps {
  current: string;
}

type Panel = "explorer" | "help";

// Also read by the shell's head script, to size the panel before it loads.
const WIDTH_KEY = "andesine:side-panel-width";
// As the app's `baseMenu` in `apps/web/src/pages/workspace/menu.tsx`.
const menu: Array<MenuItem | null> = [
  { label: "Explorer", icon: "i-lucide:files", panel: "explorer" },
  { label: "Search", icon: "i-tabler:search", shortcut: "$mod+k", search: true },
  null,
  { label: "Help", icon: "i-lucide:help-circle", panel: "help" },
  // Settings belong to a workspace: the sign-up dialog, or the app for signed-in users.
  {
    label: "Settings",
    icon: "i-lucide:settings-2",
    onClick: () => openFeature("settings")
  }
];
const findItem = (label: string): MenuItem => menu.find((item) => item?.label === label)!;
// On mobile, the explorer is the site's menu; Settings looked like one but only opened sign-up.
const bottomMenu: MenuItem[] = [
  { ...findItem("Explorer"), label: "Menu", icon: "i-lucide:menu", labeled: true },
  findItem("Search"),
  findItem("Help")
];
// Kept across page swaps, as the islands share the module.
const [panel, setPanel] = createSignal<Panel>("explorer");
const isMobile = (): boolean => !matchMedia("(min-width: 768px)").matches;

const active = (item: MenuItem): boolean => Boolean(item.panel) && item.panel === panel();
const select = (item: MenuItem, openPanel?: (panel: Panel) => void): void => {
  if (item.panel) {
    setPanel(item.panel);
    openPanel?.(item.panel);
  }

  item.onClick?.();
};
// Copies the app's panel menu: `apps/web/src/pages/workspace/menu.tsx`.
const Menu: Component<MenuProps> = (props) => (
  <div
    class={clsx(
      "flex gap-1",
      props.vertical && "flex-col",
      props.bottomNavigation ? "!contents" : props.class
    )}
  >
    <For each={props.bottomNavigation ? bottomMenu : menu}>
      {(item) => (
        <Show when={item} fallback={<div class="flex-1" />}>
          {(item) => (
            <Tooltip
              content={
                <div class="flex flex-col items-center justify-center gap-0.5">
                  <span>{item().label}</span>
                  <Show when={item().shortcut}>
                    {(shortcut) => (
                      <Shortcut class="font-mono text-[80%] opacity-50" shortcut={shortcut()} />
                    )}
                  </Show>
                </div>
              }
              placement={props.vertical ? "right" : "bottom"}
              fixed
              wrapperClass={props.bottomNavigation ? "w-full h-full" : undefined}
            >
              <div
                class={clsx(
                  "relative flex items-center justify-center",
                  props.bottomNavigation && "h-full w-full"
                )}
              >
                <Show when={active(item()) && !props.bottomNavigation}>
                  <div class="absolute left-0 top-0 h-full w-full rounded-lg bg-gradient-to-tr opacity-10 dark:opacity-20" />
                </Show>
                <Show
                  when={props.bottomNavigation}
                  fallback={
                    <IconButton
                      aria-label={item().label}
                      data-search-trigger={item().search || undefined}
                      variant={active(item()) ? "link" : "ghost"}
                      hover={!active(item())}
                      iconProps={{ class: "h-5 w-5" }}
                      icon={item().icon}
                      onClick={() => select(item(), props.openPanel)}
                    />
                  }
                >
                  <button
                    type="button"
                    data-search-trigger={item().search || undefined}
                    aria-label={item().label}
                    class={clsx(
                      "relative z-1 flex h-full w-full items-center gap-2 @hover:bg-base-200",
                      item().labeled ? "justify-start px-4" : "justify-center"
                    )}
                    onClick={() => select(item(), props.openPanel)}
                  >
                    <div class={clsx("z-1 h-5 w-5 shrink-0 text-base-400", item().icon)} />
                    <Show when={item().labeled}>
                      <span class="text-sm font-medium text-base-700">{item().label}</span>
                    </Show>
                  </button>
                </Show>
              </div>
            </Tooltip>
          )}
        </Show>
      )}
    </For>
  </div>
);
// The sign-in row in place of the app's profile menu.
const SignInRow: Component = () => (
  <div class="p-1 pr-2">
    <button
      type="button"
      class="flex w-full items-center gap-1 rounded-lg py-1 pl-1 pr-1.5 transition-colors @hover:bg-base-200"
      onClick={signIn}
    >
      {/* The `Logo` fragment's "A" mark and "ndesine" text, at the row's size. */}
      <span
        role="img"
        aria-label="Andesine"
        class="flex flex-1 items-center text-lg font-bold leading-5"
      >
        <span class="i-andesine:logo h-5 w-5 shrink-0 bg-gradient-to-tr" />
        ndesine
      </span>
      <span class="text-sm font-medium text-base-700">{signedIn() ? "Open app" : "Sign in"}</span>
      <div class="i-lucide:log-in h-4 w-4 text-base-400" />
    </button>
  </div>
);
// The panel the menu selected.
const PanelContent: Component<PanelProps> = (props) => (
  <Show when={panel() === "help"} fallback={<Explorer current={props.current} />}>
    <HelpPanel docsOrigin="" />
  </Show>
);
// As the app's left side panel in `apps/web/src/pages/workspace/layout.tsx`, collapsed at width 0.
const SidePanel: Component<PanelProps> = (props) => {
  const [width, setWidth] = createSignal<number>();
  const resize = (value: number): void => {
    setWidth(value);
    localStorage.setItem(WIDTH_KEY, `${value}`);
    document.documentElement.style.setProperty("--side-panel-width", `${value}px`);
  };

  onMount(() => {
    setWidth(Number(localStorage.getItem(WIDTH_KEY) ?? DEFAULT_SIDE_PANEL_WIDTH));
  });
  createEffect(() => {
    if (!revealedItem() || isMobile()) return;

    setPanel("explorer");
    if (untrack(width) === 0) resize(DEFAULT_SIDE_PANEL_WIDTH);
  });

  return (
    <ShellProviders>
      <Show when={width() === 0}>
        <Menu vertical class="p-3 py-2" openPanel={() => resize(DEFAULT_SIDE_PANEL_WIDTH)} />
      </Show>
      {/* Before mount, the width the shell's head script set. */}
      <SidePanelFrame width={width() === undefined ? "var(--side-panel-width)" : `${width()}px`}>
        <Menu class="w-full pl-1 pr-2" />
        <PanelContent current={props.current} />
        <SignInRow />
      </SidePanelFrame>
      <VerticalResizeHandle width={width() ?? DEFAULT_SIDE_PANEL_WIDTH} resize={resize} />
    </ShellProviders>
  );
};
// As the app's bottom navigation in `apps/web/src/pages/workspace/layout.tsx`.
const BottomNavigation: Component<PanelProps> = (props) => {
  const [opened, setOpened] = createSignal(false);

  createEffect(() => {
    if (!revealedItem() || !isMobile()) return;

    setPanel("explorer");
    setOpened(true);
  });

  return (
    <ShellProviders>
      {/* Sign-in is in the toolbar, in place of the app's compact profile menu. */}
      <Menu bottomNavigation openPanel={() => setOpened(true)} />
      {/* Out of the navigation's row; the sheet itself is in a portal. */}
      <MobilePanelSheet
        title={panel() === "help" ? "Help" : "Explorer"}
        explorer={panel() === "explorer"}
        opened={opened()}
        setOpened={setOpened}
      >
        <PanelContent current={props.current} />
      </MobilePanelSheet>
    </ShellProviders>
  );
};

export { BottomNavigation, SidePanel };
