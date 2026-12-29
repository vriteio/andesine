import { IconButton, Shortcut, Tooltip } from "@andesine/components";
import { type Component, createEffect, For, type JSX, on, onCleanup, Show } from "solid-js";
import clsx from "clsx";
import { useWorkspace } from "#web/context/workspace";
import { useLayout } from "#web/context/layout";
import { useConversation } from "#web/context/conversation";
import { usePalette } from "#web/context/palette";
import { createMediaQuery } from "@solid-primitives/media";
import { type PrimaryPanel } from "./side-panel";
import { ExtensionIconScope } from "#web/components/extensions/panel-view";
import { getAvailablePagePath, getExtensionPages, getExtensionPanels } from "#web/lib/extensions";
import { createAsync, revalidate, useLocation, useNavigate, useParams } from "@solidjs/router";
import { notificationsQuery } from "#web/lib/data";
import { ASSISTANT_PROFILE } from "#web/lib/data/people";

type MenuItem =
  | {
      label: string;
      icon: string;
      /** The extension whose icon CSS styles `icon`. */
      extension?: string;
      active?: boolean;
      count?: number;
      onlineOnly?: boolean;
      busy?: boolean;
      /** In the account menu on mobile. */
      desktopOnly?: boolean;
      link?: string;
      shortcut?: string;
      onClick?: () => void;
    }
  | { separator: true };

interface MenuProps {
  activePanel: PrimaryPanel;
  class?: string;
  direction?: "horizontal" | "vertical";
  bottomNavigation?: boolean;
  openPanel(panel: PrimaryPanel, currentEntryID?: string): void;
}
interface IconScopeProps {
  extension?: string;
  children: JSX.Element;
}
interface CountBadgeProps {
  count: number;
  class?: string;
}

// Notifications of deleted entries are hidden, so deletes change the inbox too.
const INBOX_ACTIONS = new Set([
  "comment-thread:delete",
  "entry:delete",
  "entry:restore",
  "collection:delete",
  "collection:restore"
]);

// Extension icons come from their manifest icon CSS, which applies only inside the scope.
const IconScope: Component<IconScopeProps> = (props) => (
  <Show when={props.extension} fallback={props.children}>
    {(extension) => (
      <ExtensionIconScope extension={extension()}>{props.children}</ExtensionIconScope>
    )}
  </Show>
);
// On the menu's gray, so the icon doesn't show through the tint.
const CountBadge: Component<CountBadgeProps> = (props) => {
  return (
    <span
      class={clsx(
        "pointer-events-none absolute z-2 rounded bg-base-50",
        props.class ?? "right-0 top-0"
      )}
    >
      <span class="relative flex h-3.5 min-w-3.5 items-center justify-center overflow-hidden rounded px-0.5 font-mono text-[0.625rem] font-semibold leading-none">
        <span class="absolute inset-0 bg-gradient-to-tr opacity-10" />
        <span class="relative bg-gradient-to-tr bg-clip-text text-transparent">
          {props.count > 9 ? "9+" : props.count}
        </span>
      </span>
    </span>
  );
};
const Menu: Component<MenuProps> = (props) => {
  const { layout } = useLayout();
  const palette = usePalette();
  const conversation = useConversation();
  const { currentEntryID, content, subscribeToUpdates } = useWorkspace();
  const notifications = createAsync(
    async () => (content.offline() ? null : notificationsQuery(true)),
    { initialValue: null }
  );
  const md = createMediaQuery("(min-width: 768px)");
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams<{ workspaceID: string }>();
  const extensionItems = (): MenuItem[] => {
    return getExtensionPanels("left").map((item) => ({
      label: item.panel.name,
      icon: item.panel.icon,
      extension: item.extension.name,
      onlineOnly: true,
      get active() {
        return props.activePanel === item.id;
      },
      onClick() {
        props.openPanel(item.id as PrimaryPanel);
      }
    }));
  };
  const baseMenu: MenuItem[] = [
    {
      label: "Explorer",
      icon: "i-lucide:files",
      get active() {
        return props.activePanel === "explorer";
      },
      onClick() {
        props.openPanel("explorer", currentEntryID());
      }
    },
    {
      label: "Search",
      onlineOnly: true,
      shortcut: "$mod+k",
      icon: "i-tabler:search",
      get busy() {
        return conversation.running() && !palette.opened();
      },
      onClick: () => palette.open()
    },
    { separator: true },
    {
      label: "Help",
      icon: "i-lucide:help-circle",
      get active() {
        return props.activePanel === "help" && (!md() || layout.leftSidePanelWidth > 0);
      },
      onClick() {
        props.openPanel("help");
      }
    },
    {
      label: "Notifications",
      icon: "i-lucide:inbox",
      onlineOnly: true,
      desktopOnly: true,
      get count() {
        return notifications.latest?.unreadCount;
      },
      get active() {
        return props.activePanel === "notifications" && (!md() || layout.leftSidePanelWidth > 0);
      },
      onClick() {
        props.openPanel("notifications");
      }
    },
    {
      label: "Settings",
      onlineOnly: true,
      shortcut: "$mod+,",
      icon: "i-lucide:settings-2",
      get active() {
        return props.activePanel === "settings";
      },
      onClick() {
        props.openPanel("settings");
      }
    }
  ];
  // Workspace pages open in the main area; collection and entry pages are in their menus.
  const pageItems = (): MenuItem[] => {
    return getExtensionPages("workspace").flatMap(({ extension, page }) => {
      const path = getAvailablePagePath(params.workspaceID, extension.extensionID, page, {});

      if (!path) return [];

      return [
        {
          label: page.name,
          icon: page.icon,
          extension: extension.name,
          onlineOnly: true,
          get active() {
            return location.pathname === path;
          },
          onClick() {
            navigate(path);
          }
        }
      ];
    });
  };
  const menu = (): MenuItem[] => [
    ...baseMenu.slice(0, 2),
    ...extensionItems(),
    ...pageItems(),
    ...baseMenu.slice(2)
  ];
  const isShown = (item: MenuItem) => {
    if ("separator" in item) return true;

    const isOfflineHidden = item.onlineOnly && content.offline();
    const isMobileHidden = item.desktopOnly && props.bottomNavigation;

    return !isOfflineHidden && !isMobileHidden;
  };

  // Events sent while offline are missed.
  createEffect(
    on(
      content.offline,
      (offline) => {
        if (!offline) void revalidate(notificationsQuery.key);
      },
      { defer: true }
    )
  );
  onCleanup(
    subscribeToUpdates((event) => {
      const isInboxChange =
        event.action.startsWith("notification:") || INBOX_ACTIONS.has(event.action);

      if (isInboxChange) void revalidate(notificationsQuery.key);
    })
  );

  return (
    <div
      class={clsx(
        ":base: flex gap-1",
        props.direction === "vertical" && ":base: flex-col",
        props.bottomNavigation && "!contents",
        props.class
      )}
    >
      <For each={menu().filter(isShown)}>
        {(item) => (
          <Show
            when={"separator" in item ? null : item}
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
                    {item().shortcut && (
                      <Shortcut
                        class="opacity-50 font-mono text-[80%]"
                        shortcut={item().shortcut!}
                      />
                    )}
                  </div>
                }
                placement={props.direction === "vertical" ? "right" : "bottom"}
                fixed
                wrapperClass={props.bottomNavigation ? "w-full h-full" : undefined}
              >
                <div
                  class={clsx(
                    "flex justify-center items-center relative",
                    props.bottomNavigation && "w-full h-full"
                  )}
                >
                  <Show when={item().active && !props.bottomNavigation}>
                    <div class="bg-gradient-to-tr opacity-10 dark:opacity-20 h-full w-full absolute top-0 left-0 rounded-lg" />
                  </Show>
                  <Show when={!item().active && item().count}>
                    {(count) => <CountBadge count={count()} />}
                  </Show>
                  <Show when={item().busy}>
                    <span
                      role="status"
                      aria-label={`${ASSISTANT_PROFILE.name} is answering`}
                      class="pointer-events-none absolute right-0.5 top-0.5 z-2 h-2 w-2 animate-pulse rounded-full bg-gradient-to-tr"
                    />
                  </Show>
                  <Show
                    when={props.bottomNavigation}
                    fallback={
                      <IconScope extension={item().extension}>
                        <IconButton
                          // The active item shows a gradient icon on its highlight.
                          variant={item().active ? "link" : "ghost"}
                          hover={!item().active}
                          // The ghost hover matches the side panel's gray.
                          class="@hover:bg-base-200 focus-visible:bg-base-200"
                          iconProps={{ class: "h-5 w-5" }}
                          onClick={item().onClick}
                          icon={item().icon}
                        />
                      </IconScope>
                    }
                  >
                    <button
                      type="button"
                      aria-label={item().label}
                      class={clsx(
                        "z-1 relative flex w-full items-center justify-center h-full @hover:bg-base-200"
                      )}
                      onClick={item().onClick}
                    >
                      <IconScope extension={item().extension}>
                        <div
                          class={clsx(
                            "h-5 w-5 z-1",
                            item().active ? "bg-gradient-to-tr" : "text-base-500",
                            item().icon
                          )}
                        />
                      </IconScope>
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
};

export { CountBadge, Menu };
