import {
  Button,
  DropdownArea,
  DropdownMenu,
  IconButton,
  type MenuItem,
  ToggleGroup
} from "@andesine/components";
import type { NotificationKind } from "@andesine/contracts/entities";
import { MENTION_PATTERN } from "@andesine/document";
import { createAsync, revalidate, useNavigate, useParams, useSearchParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import clsx from "clsx";
import { type Component, createEffect, createSignal, For, Show, Suspense } from "solid-js";
import { PanelLayout } from "@andesine/components/fragments";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { NotificationsSkeleton } from "./skeleton";
import { client } from "#web/lib/api";
import {
  type InboxNotification,
  membershipsQuery,
  mutedThreadsQuery,
  notificationsQuery
} from "#web/lib/data";
import { formatRelativeTime } from "#web/lib/primitives";
import { LEFT_SIDE_PANEL_PARAM, RIGHT_SIDE_PANEL_PARAM } from "../../panel-navigation";

interface MuteThreadInput {
  entryID: string;
  threadID: string;
  muted: boolean;
}
interface EntryGroup {
  entryID: string;
  entryName: string;
  notifications: InboxNotification[];
}

const KIND_DETAILS: Record<NotificationKind, { icon: string; action: string }> = {
  mention: { icon: "i-lucide:at-sign", action: "mentioned" },
  reply: { icon: "i-lucide:message-square-reply", action: "replied" },
  thread_resolved: { icon: "i-lucide:message-square-check", action: "resolved" },
  thread_reopened: { icon: "i-lucide:message-square-dot", action: "reopened" },
  suggestion_applied: { icon: "i-lucide:check", action: "applied" },
  suggestion_rejected: { icon: "i-lucide:x", action: "rejected" },
  assigned: { icon: "i-lucide:user-plus", action: "assigned" }
};

const FILTER_OPTIONS = [
  { value: "unread", label: "Unread" },
  { value: "read", label: "Read" }
];

const NotificationsPanel: Component = () => {
  const [filter, setFilter] = createSignal<"unread" | "read">("unread");
  const navigate = useNavigate();
  const { currentWorkspace } = useWorkspace();
  const notify = useNotify();
  const params = useParams<{ workspaceID: string }>();
  const [searchParams] = useSearchParams();
  const notifications = createAsync(() => notificationsQuery());
  const members = createAsync(() => membershipsQuery());
  const markReadMutation = createMutation(() => ({
    mutationFn: (input: { ids?: string[]; read?: boolean }) => {
      return client.notifications.markRead(input);
    },
    onSuccess: () => revalidate("notifications"),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to update notifications" });
    }
  }));
  const muteMutation = createMutation(() => ({
    mutationFn: ({ threadID, muted }: MuteThreadInput) => {
      return client.notifications.muteThread({ threadID, muted });
    },
    onSuccess: (_, { entryID }) => revalidate(mutedThreadsQuery.keyFor(entryID)),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to change the thread's notifications" });
    }
  }));
  const hasRead = () => Boolean(notifications()?.data.some(({ readAt }) => readAt));
  const shown = () => {
    return notifications()?.data.filter(({ readAt }) => Boolean(readAt) === (filter() === "read"));
  };
  const getProfile = (memberID: string | null) => {
    return members()?.find(({ id }) => id === memberID)?.profile;
  };
  // In the shown order, so the entry with the newest notification comes first.
  const groups = () => {
    const byEntry = new Map<string, EntryGroup>();

    for (const notification of shown() ?? []) {
      const { entryID, entryName } = notification;
      const group = byEntry.get(entryID) ?? { entryID, entryName, notifications: [] };

      group.notifications.push(notification);
      byEntry.set(entryID, group);
    }

    return [...byEntry.values()];
  };
  const getName = (memberID: string | null) => getProfile(memberID)?.name;
  const getActorName = (notification: InboxNotification) => {
    return getName(notification.actorID) ?? notification.visitor?.name ?? "Someone";
  };
  // The comment text, or the property for an assignment.
  const getQuote = (notification: InboxNotification) => {
    const excerpt = notification.kind === "assigned" ? notification.property : notification.excerpt;

    return excerpt?.replace(MENTION_PATTERN, (_, id: string) => `@${getName(id) ?? "Unknown"}`);
  };
  const openSettings = () => {
    const page = currentWorkspace()?.guest ? "personal" : "workspace";

    navigate(`/${params.workspaceID}/settings/${page}`);
  };
  const panelOptions = (): MenuItem[] => [
    {
      label: "Mark all as read",
      icon: "i-lucide:check-check",
      disabled: !notifications()?.unreadCount,
      onClick: () => markReadMutation.mutate({})
    },
    {
      label: "Notification settings",
      icon: "i-lucide:settings-2",
      onClick: () => openSettings()
    }
  ];
  const getOptions = (notification: InboxNotification, mutedThreadIDs: string[]) => {
    const { entryID, threadID } = notification;
    const read = Boolean(notification.readAt);
    const options: MenuItem[] = [
      {
        label: read ? "Mark as unread" : "Mark as read",
        icon: read ? "i-lucide:mail" : "i-lucide:mail-open",
        onClick: () => markReadMutation.mutate({ ids: [notification.id], read: !read })
      }
    ];

    if (threadID) {
      const muted = mutedThreadIDs.includes(threadID);

      options.push({
        label: muted ? "Unmute thread" : "Mute thread",
        icon: muted ? "i-lucide:bell" : "i-lucide:bell-off",
        onClick: () => muteMutation.mutate({ entryID, threadID, muted: !muted })
      });
    }

    return options;
  };
  const open = (notification: InboxNotification) => {
    const rightPanel = searchParams[RIGHT_SIDE_PANEL_PARAM];
    // Keeps the inbox open, to go through the next ones, and the right panel, e.g. comments.
    const search = new URLSearchParams({ [LEFT_SIDE_PANEL_PARAM]: "notifications" });

    if (typeof rightPanel === "string") search.set(RIGHT_SIDE_PANEL_PARAM, rightPanel);

    if (notification.threadID) search.set("thread", notification.threadID);

    if (!notification.readAt) markReadMutation.mutate({ ids: [notification.id] });

    navigate(`/${params.workspaceID}/${notification.entryID}?${search}`);
  };

  createEffect(() => {
    if (!hasRead()) setFilter("unread");
  });

  return (
    <DropdownArea>
      <PanelLayout
        title="Notifications"
        titleClass="flex-1"
        headerClass="group/notifications-header gap-2"
        class="md:flex-1"
        contentClass="pb-1"
        subheader={
          <Show when={hasRead()}>
            <div class="flex pb-2">
              <ToggleGroup
                value={filter()}
                setValue={(value) => setFilter(value === "read" ? "read" : "unread")}
                options={FILTER_OPTIONS}
                wrapperClass="p-0.5 gap-0.5"
                itemClass="px-2 py-0.5 text-sm"
              />
            </div>
          </Show>
        }
        headerActions={
          <DropdownMenu
            title="Notifications"
            cardProps={{ class: "w-52" }}
            items={panelOptions()}
            mobileSheetDragFromContent={false}
            portal={false}
            trigger={(trigger) => (
              <div
                class={clsx(
                  !trigger.opened &&
                    "opacity-20 media-mouse:opacity-0 media-mouse:group-hover/notifications-header:opacity-100"
                )}
              >
                <IconButton icon="i-lucide:ellipsis-vertical" variant="ghost" />
              </div>
            )}
          />
        }
      >
        <Suspense fallback={<NotificationsSkeleton />}>
          <div class="flex flex-col gap-3">
            <For
              each={groups()}
              fallback={
                <div class="flex flex-col">
                  <Button
                    class="flex w-full items-center justify-start gap-1 py-0.75 pl-0.75 text-row media-mouse:hover:bg-gradient-to-r media-mouse:hover:from-base-500/10 media-mouse:hover:to-transparent"
                    variant="ghost"
                    size="medium"
                    onClick={() => openSettings()}
                  >
                    <div class="flex h-6 w-6 items-center justify-center">
                      <div class="i-lucide:settings-2 h-5 w-5 text-base-400" />
                    </div>
                    <span class="min-w-0 flex-1 text-left truncate">Notification settings</span>
                  </Button>
                  <p class="mx-1 mt-1 text-left text-xs text-base-400">
                    {filter() === "read"
                      ? "No read notifications."
                      : "Mentions, replies and assignments show here."}
                  </p>
                </div>
              }
            >
              {(group) => {
                const mutedThreadIDs = createAsync(
                  () => mutedThreadsQuery(group.entryID).catch(() => []),
                  { initialValue: [] }
                );

                return (
                  <section class="flex flex-col gap-px">
                    {/* As tall as other section labels, its icon centered over the rows' icons. */}
                    <h3 class="m-0 flex min-w-0 items-center gap-0.75 pl-1.5 pr-1 text-xs leading-normal font-medium text-base-400">
                      <div class="flex h-4.5 w-4.5 shrink-0 items-center justify-center">
                        <div class="i-lucide:file-text h-4 w-4 text-base-300" />
                      </div>
                      <span class="min-w-0 truncate">{group.entryName}</span>
                    </h3>
                    <For each={group.notifications}>
                      {(notification) => (
                        <DropdownArea>
                          <div class="group flex w-full items-start rounded-lg pr-0.5 media-mouse:hover:bg-gradient-to-r media-mouse:hover:from-base-500/10 media-mouse:hover:to-transparent">
                            <button
                              type="button"
                              class="flex min-w-0 flex-1 select-none items-start gap-1 rounded-lg py-1 pl-0.75 text-left text-row focus-visible:bg-gradient-to-r focus-visible:from-base-500/10 focus-visible:to-transparent focus-visible:outline-none"
                              onClick={() => open(notification)}
                            >
                              <div class="flex w-6 shrink-0 flex-col items-center self-stretch">
                                <div class="relative flex h-6 w-full items-center justify-center">
                                  <Show
                                    when={getProfile(notification.actorID)?.image}
                                    fallback={
                                      <div
                                        class={clsx(
                                          "h-4.5 w-4.5 text-base-400",
                                          KIND_DETAILS[notification.kind].icon
                                        )}
                                      />
                                    }
                                  >
                                    {(image) => (
                                      <>
                                        <img
                                          src={image()}
                                          alt=""
                                          class="h-5 w-5 rounded-md object-cover"
                                        />
                                        <div class="absolute -bottom-0.5 -right-0.5 flex h-3 w-3 items-center justify-center rounded bg-base-100">
                                          <div
                                            class={clsx(
                                              "h-2 w-2 text-base-500",
                                              KIND_DETAILS[notification.kind].icon
                                            )}
                                          />
                                        </div>
                                      </>
                                    )}
                                  </Show>
                                </div>
                                {/* Ties the quote to the row's icon. */}
                                <Show when={getQuote(notification)}>
                                  <div class="mt-1 w-px flex-1 rounded-full bg-base-300" />
                                </Show>
                              </div>
                              <div class="flex min-w-0 flex-1 flex-col gap-1">
                                <div class="flex h-6 min-w-0 items-center gap-1">
                                  <span class="min-w-6 shrink-[100] truncate font-semibold">
                                    {getActorName(notification)}
                                  </span>
                                  <span class="min-w-0 truncate">
                                    {KIND_DETAILS[notification.kind].action}
                                  </span>
                                </div>
                                <span class="-mt-1.5 text-xs leading-4 text-base-400">
                                  {formatRelativeTime(notification.createdAt)}
                                </span>
                                <Show when={getQuote(notification)}>
                                  {(quote) => (
                                    <p class="m-0 mt-0.5 flex min-w-0 items-center gap-1 text-sm leading-tight text-base-700">
                                      <span
                                        class={clsx(
                                          "h-3.5 w-3.5 shrink-0 text-base-400",
                                          notification.kind === "assigned"
                                            ? "i-lucide:tag"
                                            : "i-lucide:quote"
                                        )}
                                      />
                                      <span class="min-w-0 truncate italic">{quote()}</span>
                                    </p>
                                  )}
                                </Show>
                              </div>
                            </button>
                            <DropdownMenu
                              class="mt-1 self-start"
                              title={`${getActorName(notification)} ${KIND_DETAILS[notification.kind].action}`}
                              cardProps={{ class: "w-48" }}
                              items={getOptions(notification, mutedThreadIDs())}
                              mobileSheetDragFromContent={false}
                              portal={false}
                              trigger={(trigger) => (
                                <div
                                  class={
                                    !trigger.opened
                                      ? "shrink-0 opacity-20 media-mouse:hidden media-mouse:group-hover:flex media-mouse:group-hover:opacity-100"
                                      : "shrink-0"
                                  }
                                >
                                  <IconButton
                                    icon="i-lucide:ellipsis-vertical"
                                    class="h-6 w-6"
                                    iconProps={{ class: "h-4 w-4" }}
                                    variant="ghost"
                                  />
                                </div>
                              )}
                            />
                          </div>
                        </DropdownArea>
                      )}
                    </For>
                  </section>
                );
              }}
            </For>
          </div>
        </Suspense>
      </PanelLayout>
    </DropdownArea>
  );
};

export { NotificationsPanel };
