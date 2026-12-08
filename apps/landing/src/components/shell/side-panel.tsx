import { Explorer } from "./explorer";
import { links } from "../../links";
import {
  DropdownProvider,
  IconButton,
  ShortcutsProvider,
  Tooltip,
  TooltipProvider
} from "@andesine/components";
import { type Component, For, type ParentComponent, Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import clsx from "clsx";

interface MenuItem {
  label: string;
  icon: string;
  active?: boolean;
  link?: string;
}

interface MenuProps {
  bottomNavigation?: boolean;
}

interface SidePanelProps {
  current: string;
  /** In the phone sheet, only the explorer shows. */
  sheet?: boolean;
}

const menu: Array<MenuItem | null> = [
  { label: "Explorer", icon: "i-lucide:files", active: true },
  { label: "Docs", icon: "i-lucide:book-open", link: links.docs },
  null,
  { label: "Help", icon: "i-lucide:help-circle", link: links.legal.support },
  { label: "GitHub", icon: "i-mdi:github", link: links.repository }
];

// The app's providers, for its tooltips and menus.
const ShellProviders: ParentComponent = (props) => (
  <TooltipProvider>
    <DropdownProvider>
      <ShortcutsProvider>{props.children}</ShortcutsProvider>
    </DropdownProvider>
  </TooltipProvider>
);
// Copies the app's panel menu: `apps/web/src/pages/workspace/menu.tsx`.
const Menu: Component<MenuProps> = (props) => (
  <div class={clsx("flex gap-1", props.bottomNavigation ? "contents" : "w-full pl-1 pr-2")}>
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
              content={item().label}
              placement="bottom"
              fixed
              wrapperClass={props.bottomNavigation ? "w-full h-full" : undefined}
            >
              <div
                class={clsx(
                  "relative flex items-center justify-center",
                  props.bottomNavigation && "h-full w-full"
                )}
              >
                <Show when={item().active && !props.bottomNavigation}>
                  <div class="absolute left-0 top-0 h-full w-full rounded-lg bg-gradient-to-tr opacity-10" />
                </Show>
                <Show
                  when={props.bottomNavigation}
                  fallback={
                    <IconButton
                      aria-label={item().label}
                      variant={item().active ? "link" : "ghost"}
                      hover={!item().active}
                      iconProps={{ class: "h-5 w-5" }}
                      icon={item().icon}
                      link={item().link}
                    />
                  }
                >
                  <Dynamic
                    component={item().link ? "a" : "button"}
                    type={item().link ? undefined : "button"}
                    href={item().link}
                    popovertarget={item().link ? undefined : "explorer-sheet"}
                    aria-label={item().label}
                    class="relative z-1 flex h-full w-full items-center justify-center @hover:bg-gray-200"
                  >
                    <div
                      class={clsx(
                        "z-1 h-5 w-5",
                        item().active ? "bg-gradient-to-tr" : "text-gray-500",
                        item().icon
                      )}
                    />
                  </Dynamic>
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
    <Tooltip content="Sign in to your workspace" placement="top" fixed wrapperClass="w-full">
      <a
        href={links.cloudApp}
        class="flex w-full items-center gap-1 rounded-lg px-1 py-1 transition-colors @hover:bg-gray-200"
      >
        <div class="i-andesine:logo h-5 w-5 shrink-0 bg-gradient-to-tr" />
        <span class="flex-1 truncate text-start text-sm font-medium">Andesine</span>
        <span class="text-sm font-medium text-gray-700">Sign in</span>
        <div class="i-lucide:log-in h-4 w-4 text-gray-400" />
      </a>
    </Tooltip>
  </div>
);
// Copies the app's left side panel in `apps/web/src/pages/workspace/layout.tsx`.
const SidePanel: Component<SidePanelProps> = (props) => (
  <ShellProviders>
    <Show when={!props.sheet} fallback={<Explorer current={props.current} />}>
      <div class="flex h-full w-full flex-col py-2 pl-2 pr-1">
        <Menu />
        <Explorer current={props.current} />
        <SignInRow />
      </div>
    </Show>
  </ShellProviders>
);
const BottomNavigation: Component = () => (
  <ShellProviders>
    <Menu bottomNavigation />
  </ShellProviders>
);

export { BottomNavigation, ShellProviders, SidePanel };
