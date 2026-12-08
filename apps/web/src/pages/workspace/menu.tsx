import { IconButton, Shortcut, Tooltip } from "@andesine/components";
import { type Component, For, type JSX, onCleanup, Show } from "solid-js";
import clsx from "clsx";
import { useWorkspace } from "#web/context/workspace";
import { useLayout } from "#web/context/layout";
import { createMediaQuery } from "@solid-primitives/media";
import { type PrimaryPanel } from "./side-panel";
import { ExtensionIconScope } from "#web/components/extensions/panel-view";
import { getAvailablePagePath, getExtensionPages, getExtensionPanels } from "#web/lib/extensions";
import { createAsync, revalidate, useLocation, useNavigate, useParams } from "@solidjs/router";
import { notificationsQuery } from "#web/lib/data";

type MenuItem =
  | {
      label: string;
      icon: string;
      /** The extension whose icon CSS styles `icon`. */
      extension?: string;
      active?: boolean;
      /** Shows a dot, e.g. for unread notifications. */
      badge?: boolean;
      onlineOnly?: boolean;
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
  openSearch(): void;
  openPanel(panel: PrimaryPanel, currentEntryID?: string): void;
}
interface IconScopeProps {
  extension?: string;
  children: JSX.Element;
}

// Extension icons come from their manifest icon CSS, which applies only inside the scope.
const IconScope: Component<IconScopeProps> = (props) => (
  <Show when={props.extension} fallback={props.children}>
    {(extension) => (
      <ExtensionIconScope extension={extension()}>{props.children}</ExtensionIconScope>
    )}
  </Show>
);
const Menu: Component<MenuProps> = (props) => {
  const { layout } = useLayout();
  const { currentEntryID, content, subscribeToUpdates } = useWorkspace();
  // With an initial value, so the menu doesn't suspend while the count loads.
  const notifications = createAsync(
    async () => {
      if (content.offline()) return null;

      return notificationsQuery().catch((error: unknown) => {
        console.error(error);
        return null;
      });
    },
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
      label: "Notifications",
      icon: "i-lucide:bell",
      onlineOnly: true,
      get badge() {
        return Boolean(notifications.latest?.unreadCount);
      },
      get active() {
        return props.activePanel === "notifications" && (!md() || layout.leftSidePanelWidth > 0);
      },
      onClick() {
        props.openPanel("notifications");
      }
    },
    {
      label: "Search",
      onlineOnly: true,
      shortcut: "$mod+k",
      icon: "i-tabler:search",
      onClick: props.openSearch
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

  onCleanup(
    subscribeToUpdates((event) => {
      if (event.action === "notification:create") void revalidate("notifications");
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
      <For
        each={menu().filter(
          (item) => !("onlineOnly" in item && item.onlineOnly && content.offline())
        )}
      >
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
                  <Show when={item().badge}>
                    <div
                      class="pointer-events-none absolute top-1 right-1 z-2 h-2 w-2 rounded-full bg-gradient-to-tr"
                      aria-label="Unread"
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

export { Menu };
