import { Explorer } from "./explorer";
import { signedIn } from "./auth";
import { openSignIn, openSignUp } from "./sign-up-dialog";
import { notify } from "./notifications";
import {
  DEFAULT_SIDE_PANEL_WIDTH,
  HelpPanel,
  MobilePanelSheet,
  SidePanelFrame,
  VerticalResizeHandle
} from "@andesine/web/landing";
import {
  DropdownProvider,
  IconButton,
  Shortcut,
  ShortcutsProvider,
  Tooltip,
  TooltipProvider
} from "@andesine/components";
import { type Component, createSignal, For, onMount, type ParentComponent, Show } from "solid-js";
import clsx from "clsx";

interface MenuItem {
  label: string;
  icon: string;
  /** The side panel it shows. */
  panel?: Panel;
  shortcut?: string;
  /** Opens the search dialog, which handles `[data-search-trigger]` clicks. */
  search?: boolean;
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
// Settings belong to a workspace, so visitors are asked to sign up; signed-in users go to the app.
const openSettings = (): void => {
  if (!signedIn()) notify({ type: "info", text: "Sign up to set up your own workspace" });

  void openSignUp();
};
// As the app's `baseMenu` in `apps/web/src/pages/workspace/menu.tsx`.
const menu: Array<MenuItem | null> = [
  { label: "Explorer", icon: "i-lucide:files", panel: "explorer" },
  { label: "Search", icon: "i-tabler:search", shortcut: "$mod+k", search: true },
  null,
  { label: "Help", icon: "i-lucide:help-circle", panel: "help" },
  { label: "Settings", icon: "i-lucide:settings-2", onClick: openSettings }
];
// Kept across page swaps, as the islands share the module.
const [panel, setPanel] = createSignal<Panel>("explorer");

// The app's providers, for its tooltips and menus.
const ShellProviders: ParentComponent = (props) => (
  <TooltipProvider>
    <DropdownProvider>
      <ShortcutsProvider>{props.children}</ShortcutsProvider>
    </DropdownProvider>
  </TooltipProvider>
);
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
    <For each={menu}>
      {(item) => (
        <Show
          when={item}
          fallback={
            <Show when={!props.bottomNavigation}>
              <div class="flex-1" />
            </Show>
          }
        >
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
                  <div class="absolute left-0 top-0 h-full w-full rounded-lg bg-gradient-to-tr opacity-10" />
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
                    class="relative z-1 flex h-full w-full items-center justify-center @hover:bg-gray-200"
                    onClick={() => select(item(), props.openPanel)}
                  >
                    <div
                      class={clsx(
                        "z-1 h-5 w-5",
                        active(item()) ? "bg-gradient-to-tr" : "text-gray-500",
                        item().icon
                      )}
                    />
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
      class="flex w-full items-center gap-1 rounded-lg py-1 pl-1 pr-1.5 transition-colors @hover:bg-gray-200"
      onClick={openSignIn}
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
      <span class="text-sm font-medium text-gray-700">{signedIn() ? "Open app" : "Sign in"}</span>
      <div class="i-lucide:log-in h-4 w-4 text-gray-400" />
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

  return (
    <ShellProviders>
      <Menu bottomNavigation openPanel={() => setOpened(true)} />
      {/* In place of the app's compact profile menu. */}
      <button
        type="button"
        aria-label={signedIn() ? "Open app" : "Sign in"}
        class="relative z-1 flex h-full w-full items-center justify-center @hover:bg-gray-200"
        onClick={openSignIn}
      >
        <div class="i-andesine:logo h-5 w-5 bg-gradient-to-tr" />
      </button>
      {/* Out of the navigation's grid; the sheet itself is in a portal. */}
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

export { BottomNavigation, ShellProviders, SidePanel };
