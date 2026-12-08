import { IconButton, Skeleton, ToggleGroup, Tooltip } from "@andesine/components";
import type { NotificationKind } from "@andesine/contracts/entities";
import { MENTION_PATTERN } from "@andesine/document";
import { createAsync, revalidate, useNavigate, useParams, useSearchParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import clsx from "clsx";
import { type Component, createEffect, createSignal, For, Show, Suspense } from "solid-js";
import { PanelLayout } from "#web/components/panel-layout";
import { useNotify } from "#web/context/notifications";
import { client } from "#web/lib/api";
import { type InboxNotification, membershipsQuery, notificationsQuery } from "#web/lib/data";
import { formatDateTime, formatShortTime } from "#web/lib/primitives";
import { LEFT_SIDE_PANEL_PARAM, RIGHT_SIDE_PANEL_PARAM } from "../../panel-navigation";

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
  const notify = useNotify();
  const params = useParams<{ workspaceID: string }>();
  const [searchParams] = useSearchParams();
  const notifications = createAsync(() => notificationsQuery());
  const members = createAsync(() => membershipsQuery());
  const markReadMutation = createMutation(() => ({
    mutationFn: (input: { ids?: string[] }) => client.notifications.markRead(input),
    onSuccess: () => revalidate("notifications"),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to mark notifications as read" });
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
    <PanelLayout
      title="Notifications"
      titleClass="flex-1"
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
        <Show when={filter() === "unread" && notifications()?.unreadCount}>
          <Tooltip content="Mark all as read" fixed>
            <IconButton
              icon="i-lucide:check-check"
              variant="ghost"
              aria-label="Mark all as read"
              loading={markReadMutation.isPending}
              onClick={() => markReadMutation.mutate({})}
            />
          </Tooltip>
        </Show>
      }
    >
      <Suspense fallback={<Skeleton class="h-11 w-full rounded-lg" />}>
        <div class="flex flex-col gap-2">
          <For
            each={groups()}
            fallback={
              <p class="mx-1 text-left text-xs text-gray-400">
                {filter() === "read" ? "No read notifications." : "No unread notifications."}
              </p>
            }
          >
            {(group) => (
              <section class="flex flex-col gap-0.5">
                <h3 class="m-0 flex min-w-0 items-center gap-1 pl-0.75 pr-1 text-xs font-medium text-gray-500">
                  <div class="flex w-6 shrink-0 justify-center">
                    <div class="i-lucide:file-text h-3.5 w-3.5" />
                  </div>
                  <span class="min-w-0 truncate">{group.entryName}</span>
                </h3>
                <For each={group.notifications}>
                  {(notification) => (
                    <button
                      type="button"
                      class="flex w-full select-none items-start gap-1 rounded-lg py-1 pl-0.75 pr-1 text-left text-row media-mouse:hover:bg-gradient-to-r media-mouse:hover:from-gray-500/10 media-mouse:hover:to-transparent focus-visible:bg-gradient-to-r focus-visible:from-gray-500/10 focus-visible:to-transparent focus-visible:outline-none"
                      onClick={() => open(notification)}
                    >
                      <div class="relative flex h-5 w-6 shrink-0 items-center justify-center">
                        <Show
                          when={getProfile(notification.actorID)?.image}
                          fallback={
                            <div
                              class={clsx(
                                "h-4.5 w-4.5 text-gray-400",
                                KIND_DETAILS[notification.kind].icon
                              )}
                            />
                          }
                        >
                          {(image) => (
                            <>
                              <img src={image()} alt="" class="h-5 w-5 rounded-md object-cover" />
                              <div class="absolute -bottom-1 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white ring-1 ring-gray-200">
                                <div
                                  class={clsx(
                                    "h-2.5 w-2.5 text-gray-500",
                                    KIND_DETAILS[notification.kind].icon
                                  )}
                                />
                              </div>
                            </>
                          )}
                        </Show>
                      </div>
                      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                        <div class="flex h-5 min-w-0 items-center gap-1">
                          <span class="min-w-6 shrink-[100] truncate font-semibold">
                            {getActorName(notification)}
                          </span>
                          <span class="min-w-0 grow truncate">
                            {KIND_DETAILS[notification.kind].action}
                          </span>
                          <Tooltip content={formatDateTime(notification.createdAt)} fixed>
                            <span class="shrink-0 text-xs text-gray-400">
                              {formatShortTime(notification.createdAt)}
                            </span>
                          </Tooltip>
                        </div>
                        <Show when={getQuote(notification)}>
                          {(quote) => (
                            <p class="m-0 truncate border-l-2 border-gray-200 pl-1.5 text-sm leading-tight text-gray-600">
                              {quote()}
                            </p>
                          )}
                        </Show>
                      </div>
                    </button>
                  )}
                </For>
              </section>
            )}
          </For>
        </div>
      </Suspense>
    </PanelLayout>
  );
};

export { NotificationsPanel };
