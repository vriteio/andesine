import { createAsync } from "@solidjs/router";
import { usePalette } from "#web/context/palette";
import { usePublishing } from "#web/context/publishing";
import { useWorkspace } from "#web/context/workspace";
import { notificationsQuery, useMarkReadMutation } from "#web/lib/data";
import { useExplorerView } from "../../side-panel/explorer/explorer-view";
import { type Command, onlyIf, toPaletteOptions, withGroup } from "./command";
import { useOpenPage } from "./use-open-page";

const useWorkspaceCommands = () => {
  const openPage = useOpenPage();
  const palette = usePalette();
  const publishing = usePublishing();
  const view = useExplorerView();
  const markReadMutation = useMarkReadMutation();
  const { content, currentWorkspace, hasPermission } = useWorkspace();
  // The initial value keeps the page from suspending.
  const notifications = createAsync(
    async () => (palette.opened() ? notificationsQuery(true).catch(() => null) : null),
    { initialValue: null }
  );
  const getPublishingCommands = (): Command[] => {
    const codes = new Set(["published", publishing.channel()]);
    const hasError =
      publishing.channelsError() || publishing.entryOverlaysError() || publishing.statusError();

    for (const { code } of publishing.channels()) codes.add(code);

    if (!content.publishing()?.enabledCollectionIDs.size) return [];

    return [
      ...onlyIf(codes.size > 1, {
        id: "change_channel",
        label: "Channel",
        icon: "i-lucide:radio",
        hint: publishing.getChannelName(),
        description: "Changes the publishing channel that the app shows",
        searchable: true,
        input: {
          placeholder: "Choose a channel",
          options: () => {
            const channels = [...codes].map((code) => ({
              value: code,
              label: publishing.getChannelName(code)
            }));

            return toPaletteOptions(channels, "i-lucide:radio", publishing.channel());
          }
        },
        run: (input) => publishing.setChannel(input)
      }),
      ...onlyIf(hasError, {
        id: "retry_publishing_status",
        label: "Retry publishing status",
        icon: "i-lucide:refresh-cw",
        run: publishing.retry
      })
    ];
  };

  return (): Command[] => {
    const unreadCount = notifications.latest?.unreadCount;
    const workspace = currentWorkspace();
    const canInvite = hasPermission("memberships") && !workspace?.guest;
    const canInviteGuests = canInvite && workspace?.subscriptionPlan === "pro";

    return withGroup("Workspace", [
      ...onlyIf(canInvite, {
        id: "invite_member",
        label: "Invite member",
        keywords: "add people user",
        icon: "i-lucide:user-plus",
        description: "Opens the page to invite people",
        run: () => openPage("settings/invite")
      }),
      ...onlyIf(canInviteGuests, {
        id: "invite_guest",
        label: "Invite guest",
        keywords: "add people user",
        icon: "i-tabler:user-share",
        run: () => openPage("settings/invite?kind=guest")
      }),
      ...onlyIf(unreadCount, {
        id: "mark_notifications_read",
        label: "Mark all as read",
        icon: "i-lucide:check-check",
        hint: `${unreadCount} unread`,
        run: () => markReadMutation.mutate({})
      }),
      ...getPublishingCommands(),
      {
        id: "toggle_hidden",
        label: view.showHidden() ? "Hide hidden collections" : "Show hidden collections",
        keywords: "show hide built-in agent templates trash",
        icon: view.showHidden() ? "i-lucide:eye-off" : "i-lucide:eye",
        description: "Shows or hides .Agent, .Templates and .Trash in the explorer",
        run: () => view.setShowHidden(!view.showHidden())
      },
      {
        id: "open_entry",
        label: "Open an entry",
        icon: "i-lucide:file-text",
        description: "Opens an entry in the member's tab",
        hidden: true,
        input: { placeholder: "ID of the entry (ent_...)" },
        run: (input) => {
          if (!content.entries.get({ entryID: input })) throw new Error("The entry wasn't found");

          openPage(input);
        }
      }
    ]);
  };
};

export { useWorkspaceCommands };
