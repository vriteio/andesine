import { PanelLayout } from "@andesine/components/fragments";
import { createAsync, useLocation, useParams } from "@solidjs/router";
import { type Component, createMemo, For, Show } from "solid-js";

import { MenuSection } from "#web/components/menu-section";
import { useWorkspace } from "#web/context/workspace";
import { config } from "#web/lib/api";
import { extensionsQuery } from "#web/lib/data";
import { useRouteEntityName, useRouteExtension } from "#web/lib/navigation";
import { isSystemDisabled } from "../settings/extensions/state";
import { type SettingsMenuItem, SettingsMenuItemRow } from "./settings-menu-item";

interface SettingsMenuGroup {
  label?: string;
  items: SettingsMenuItem[];
}

const SettingsMenu: Component = () => {
  const location = useLocation();
  const params = useParams<{
    groupID?: string;
    keyID?: string;
    membershipID?: string;
    roleID?: string;
    webhookID?: string;
    workspaceID?: string;
    extensionID?: string;
    scope?: string;
    name?: string;
  }>();
  const { sessions, currentWorkspace, hasPermission } = useWorkspace();
  const routeExtension = useRouteExtension();
  const entityName = useRouteEntityName();
  const settingsPath = () => `/${params.workspaceID || ""}/settings`;
  // Managers see when an update or a revocation keeps an extension disabled.
  const extensions = createAsync(async () => {
    const workspaceID = params.workspaceID;

    if (!config.PUBLIC_EXTENSIONS_ENABLED || !workspaceID) return [];

    return extensionsQuery(workspaceID).catch(() => []);
  });
  const isRoute = (route: string) => location.pathname === `${settingsPath()}${route}`;
  const userName = createMemo(() => {
    const user = sessions().find((session) => session.user.id === currentWorkspace()?.userID)?.user;

    return user?.name || user?.email || "Profile";
  });
  const menu = createMemo<SettingsMenuGroup[]>(() => {
    const editingRole = Boolean(params.roleID);
    const editingGroup = Boolean(params.groupID);
    const editingKey = Boolean(params.keyID);
    const roleActive = isRoute("/role") || editingRole;
    const groupActive = isRoute("/group") || editingGroup;
    const keyActive = isRoute("/key") || editingKey;
    const publishableKey = keyActive && location.query.kind === "publishable";
    const bulkInvite = isRoute("/invite") && location.query.type === "bulk";
    const guestInvite = isRoute("/invite") && location.query.kind === "guest";
    const memberPage = location.pathname.startsWith(`${settingsPath()}/member/`);
    const editingWebhook = Boolean(params.webhookID) && !params.extensionID;
    const viewingEvents = editingWebhook && location.pathname.endsWith("/events");
    const webhookActive = isRoute("/webhook") || editingWebhook;
    const isPro = currentWorkspace()?.subscriptionPlan === "pro";
    const editingExtension = Boolean(params.extensionID);
    const installingExtension = Boolean(params.scope);
    const viewingExtensionEvents = editingExtension && location.pathname.endsWith("/events");
    const viewingExtensionSettings = editingExtension && location.pathname.endsWith("/settings");
    // The overview and settings pages name the extension; the events page names the webhook.
    const namesExtension = editingExtension && !viewingExtensionEvents;
    const extension = namesExtension ? routeExtension() : null;
    const needsAttention =
      hasPermission("extensions") && (extensions() ?? []).some(isSystemDisabled);

    return [
      {
        label: "Personal",
        items: [
          {
            icon: "i-lucide:circle-user",
            label: userName(),
            href: `${settingsPath()}/personal`,
            active: isRoute("/personal") || location.pathname === settingsPath()
          }
        ]
      },
      ...(currentWorkspace() && !currentWorkspace()!.guest
        ? [
            {
              label: "Workspace",
              items: [
                {
                  icon: "i-lucide:hexagon",
                  label: "General",
                  href: `${settingsPath()}/workspace`,
                  active: isRoute("/workspace")
                },
                {
                  icon: "i-tabler:puzzle",
                  label: "Extensions",
                  href: `${settingsPath()}/extensions`,
                  active: isRoute("/extensions"),
                  visible: config.PUBLIC_EXTENSIONS_ENABLED,
                  indicator: needsAttention,
                  subItems: [
                    {
                      icon: installingExtension
                        ? "i-lucide:download"
                        : viewingExtensionEvents
                          ? "i-lucide:send"
                          : viewingExtensionSettings
                            ? "i-lucide:settings-2"
                            : "i-lucide:info",
                      label: installingExtension
                        ? "Install extension"
                        : viewingExtensionEvents
                          ? "Webhook events"
                          : viewingExtensionSettings
                            ? extension
                              ? `${extension.displayName} settings`
                              : "Extension settings"
                            : (extension?.displayName ?? "Extension"),
                      extensionIcon: extension,
                      href: installingExtension
                        ? `${settingsPath()}/extension-install/${params.scope}/${params.name}`
                        : `${settingsPath()}/extension/${encodeURIComponent(params.extensionID || "")}${viewingExtensionSettings ? "/settings" : ""}`,
                      active: editingExtension || installingExtension,
                      visible: editingExtension || installingExtension
                    }
                  ]
                },
                {
                  icon: "i-tabler:terminal-2",
                  label: "API",
                  href: `${settingsPath()}/api`,
                  active: isRoute("/api"),
                  visible: hasPermission("read:api_keys") || hasPermission("read:webhooks"),
                  subItems: [
                    {
                      icon: publishableKey ? "i-tabler:circle-key" : "i-lucide:key-round",
                      label: `${editingKey ? "Edit" : "Create"} ${publishableKey ? "publishable" : "secret"} key`,
                      href: `${editingKey ? `${settingsPath()}/key/${encodeURIComponent(params.keyID!)}` : `${settingsPath()}/key`}?kind=${publishableKey ? "publishable" : "secret"}`,
                      active: keyActive,
                      visible: Boolean(params.keyID) || hasPermission("read:api_keys")
                    },
                    {
                      icon: "i-lucide:webhook",
                      label: viewingEvents
                        ? "Webhook events"
                        : editingWebhook
                          ? "Edit webhook"
                          : "Create webhook",
                      href: editingWebhook
                        ? `${settingsPath()}/webhook/${encodeURIComponent(params.webhookID!)}${viewingEvents ? "/events" : ""}`
                        : `${settingsPath()}/webhook`,
                      active: webhookActive,
                      visible: editingWebhook
                        ? hasPermission("read:webhooks")
                        : hasPermission("webhooks")
                    }
                  ]
                },
                {
                  icon: "i-lucide:credit-card",
                  label: "Billing",
                  href: `${settingsPath()}/billing`,
                  active: isRoute("/billing"),
                  visible: hasPermission("read:billing") && currentWorkspace()?.billingEnabled
                }
              ]
            },
            {
              label: "Content",
              items: [
                {
                  icon: "i-lucide:radio",
                  label: "Publishing",
                  href: `${settingsPath()}/publishing`,
                  active: isRoute("/publishing"),
                  visible: true
                },
                {
                  icon: "i-tabler:world-share",
                  label: "Sharing",
                  href: `${settingsPath()}/sharing`,
                  active: isRoute("/sharing"),
                  visible: hasPermission("sharing") || hasPermission("workspace")
                }
              ]
            },
            {
              label: "People",
              items: [
                {
                  icon: "i-lucide:users",
                  label: "Members",
                  href: `${settingsPath()}/members`,
                  active: isRoute("/members"),
                  subItems: [
                    {
                      icon: "i-lucide:user-plus",
                      label: `Invite member${bulkInvite ? "s" : ""}`,
                      href: `${settingsPath()}/invite`,
                      active: isRoute("/invite") && !guestInvite,
                      visible: hasPermission("memberships")
                    },
                    {
                      icon: "i-lucide:user",
                      label: entityName() ?? "Member",
                      href: `${settingsPath()}/member/${encodeURIComponent(params.membershipID || "")}`,
                      active: true,
                      visible: memberPage
                    }
                  ]
                },
                {
                  icon: "i-tabler:users-share",
                  label: "Guests",
                  href: `${settingsPath()}/guests`,
                  active: isRoute("/guests"),
                  visible: isPro,
                  subItems: [
                    {
                      icon: "i-lucide:user-plus",
                      label: `Invite guest${bulkInvite ? "s" : ""}`,
                      href: `${settingsPath()}/invite?kind=guest`,
                      active: isRoute("/invite") && guestInvite,
                      visible: hasPermission("memberships")
                    },
                    {
                      icon: "i-tabler:user-share",
                      label: entityName() ?? "Guest",
                      href: `${settingsPath()}/guest/${encodeURIComponent(params.membershipID || "")}`,
                      active: true,
                      visible: Boolean(params.membershipID) && !memberPage
                    }
                  ]
                },
                {
                  icon: "i-tabler:users-group",
                  label: "Groups",
                  href: `${settingsPath()}/groups`,
                  active: isRoute("/groups"),
                  subItems: [
                    {
                      icon: editingGroup ? "i-tabler:users" : "i-lucide:circle-plus",
                      label: editingGroup ? (entityName() ?? "Edit group") : "Create group",
                      href: editingGroup
                        ? `${settingsPath()}/group/${encodeURIComponent(params.groupID!)}`
                        : `${settingsPath()}/group`,
                      active: groupActive,
                      visible: hasPermission("memberships") && isPro
                    }
                  ]
                },
                {
                  icon: "i-lucide:shield",
                  label: "Roles",
                  href: `${settingsPath()}/roles`,
                  active: isRoute("/roles"),
                  subItems: [
                    {
                      icon: editingRole ? "i-lucide:shield-cog-corner" : "i-lucide:circle-plus",
                      label: editingRole ? (entityName() ?? "Edit role") : "Create role",
                      href: editingRole
                        ? `${settingsPath()}/role/${encodeURIComponent(params.roleID!)}`
                        : `${settingsPath()}/role`,
                      active: roleActive,
                      visible: hasPermission("roles") && isPro
                    }
                  ]
                }
              ]
            }
          ]
        : [])
    ];
  });

  return (
    <PanelLayout title="Settings" class="md:flex-1" contentClass="pb-1">
      <div class="flex flex-col gap-3">
        <For each={menu().filter(({ items }) => items.some((item) => item.visible ?? true))}>
          {(subMenu) => (
            <MenuSection label={subMenu.label}>
              <For each={subMenu.items.filter((item) => item.visible ?? true)}>
                {(item) => {
                  const activeChild = () => {
                    return item.subItems?.find((subItem) => {
                      return (subItem.visible ?? true) && subItem.active;
                    });
                  };

                  return (
                    <>
                      <SettingsMenuItemRow item={item} />
                      <Show when={activeChild()}>
                        {(child) => (
                          <div class="relative flex">
                            <div class="pointer-events-none absolute inset-0 rounded-lg bg-gradient-to-r from-secondary via-primary to-transparent opacity-10 dark:opacity-20" />
                            <div class="relative flex min-w-3.75 items-center justify-end pl-0.75">
                              <div class="h-full w-px rounded-full bg-gradient-to-b" />
                            </div>
                            <div class="relative flex min-w-0 flex-1 flex-col">
                              <SettingsMenuItemRow item={child()} nested activeBackground={false} />
                            </div>
                          </div>
                        )}
                      </Show>
                    </>
                  );
                }}
              </For>
            </MenuSection>
          )}
        </For>
      </div>
    </PanelLayout>
  );
};

export { SettingsMenu };
