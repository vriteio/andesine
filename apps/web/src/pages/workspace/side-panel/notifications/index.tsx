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
import {
  createAsync,
  createAsyncStore,
  useNavigate,
  useParams,
  useSearchParams
} from "@solidjs/router";
import clsx from "clsx";
import {
  type Component,
  createEffect,
  createMemo,
  createSignal,
  For,
  Show,
  Suspense
} from "solid-js";
import { PanelLayout } from "@andesine/components/fragments";
import { useWorkspace } from "#web/context/workspace";
import { NotificationsSkeleton } from "./skeleton";
import {
  ASSISTANT_PROFILE,
  type InboxNotification,
  membershipsQuery,
  mutedThreadsQuery,
  notificationsQuery,
  useMarkReadMutation,
  useMuteThreadMutation
} from "#web/lib/data";
import { formatRelativeTime } from "#web/lib/primitives";
import { LEFT_SIDE_PANEL_PARAM, RIGHT_SIDE_PANEL_PARAM } from "../../panel-navigation";

interface KindDetails {
  icon: string;
  action: string;
}
interface NotificationsPanelProps {
  onOpen?: () => void;
}
interface EntryGroup {
  entryID: string;
  entryName: string;
  notifications: InboxNotification[];
}

type PersonProfile = Partial<Record<"name" | "email" | "image", string>>;

const KIND_DETAILS: Record<NotificationKind, KindDetails> = {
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

const NotificationsPanel: Component<NotificationsPanelProps> = (props) => {
  const [filter, setFilter] = createSignal<"unread" | "read">("unread");
  const navigate = useNavigate();
  const { currentWorkspace } = useWorkspace();
  const params = useParams<{ workspaceID: string }>();
  const [searchParams] = useSearchParams();
  // As stores, so rows and their open menus stay when the lists load again.
  const unread = createAsyncStore(() => notificationsQuery(true), { reconcile: { key: "id" } });
  const read = createAsyncStore(() => notificationsQuery(false), { reconcile: { key: "id" } });
  const members = createAsync(() => membershipsQuery().catch(() => []));
  const markReadMutation = useMarkReadMutation();
  const muteMutation = useMuteThreadMutation();
  const hasRead = () => Boolean(read()?.data.length);
  const shown = () => (filter() === "read" ? read() : unread())?.data;
  // Newest entry first, as shown.
  const groups = createMemo(() => {
    const byEntry = new Map<string, EntryGroup>();

    for (const notification of shown() ?? []) {
      const { entryID, entryName } = notification;
      const group = byEntry.get(entryID) ?? { entryID, entryName, notifications: [] };

      group.notifications.push(notification);
      byEntry.set(entryID, group);
    }

    return [...byEntry.values()];
  });
  const getProfile = (memberID: string | null): PersonProfile | undefined => {
    if (memberID && memberID === currentWorkspace()?.assistant.memberID) return ASSISTANT_PROFILE;

    return members()?.find(({ id }) => id === memberID)?.profile;
  };
  const getName = (memberID: string | null) => {
    const profile = getProfile(memberID);

    return profile?.name || profile?.email || undefined;
  };
  const getActorName = (notification: InboxNotification) => {
    return getName(notification.actorID) ?? notification.visitor?.name ?? "Someone";
  };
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
      disabled: !unread()?.unreadCount,
      onClick: () => markReadMutation.mutate({})
    },
    {
      label: "Notification settings",
      icon: "i-lucide:settings-2",
      onClick: openSettings
    }
  ];
  const getOptions = (notification: InboxNotification, mutedThreadIDs: string[]) => {
    const { entryID, threadID } = notification;
    const isRead = Boolean(notification.readAt);
    const options: MenuItem[] = [
      {
        label: isRead ? "Mark as unread" : "Mark as read",
        icon: isRead ? "i-lucide:mail" : "i-lucide:mail-open",
        onClick: () => markReadMutation.mutate({ ids: [notification.id], read: !isRead })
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
    const search = new URLSearchParams();

    // Keeps the shown panels, e.g. the inbox to go through the next ones.
    for (const param of [LEFT_SIDE_PANEL_PARAM, RIGHT_SIDE_PANEL_PARAM]) {
      const value = searchParams[param];

      if (typeof value === "string") search.set(param, value);
    }

    if (notification.threadID) search.set("thread", notification.threadID);

    // The entry marks its thread's notifications read once it shows the thread.
    if (!notification.readAt && !notification.threadID) {
      markReadMutation.mutate({ ids: [notification.id] });
    }

    navigate(`/${params.workspaceID}/${notification.entryID}?${search}`);
    props.onOpen?.();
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
        // Own boundaries, so the panel shows while the lists load.
        subheader={
          <Suspense>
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
          </Suspense>
        }
        headerActions={
          <Suspense>
            <DropdownMenu
              title="Notifications"
              cardProps={{ class: "w-52" }}
              items={panelOptions()}
              mobileSheetDragFromContent={false}
              portal={false}
              trigger={(trigger) => (
                <div
                  class={clsx(
                    (!trigger.opened || trigger.contextMenu) &&
                      "opacity-20 media-mouse:opacity-0 media-mouse:group-hover/notifications-header:opacity-100"
                  )}
                >
                  <IconButton icon="i-lucide:ellipsis-vertical" variant="ghost" />
                </div>
              )}
            />
          </Suspense>
        }
      >
        <Suspense fallback={<NotificationsSkeleton />}>
          <div class="flex flex-col gap-3">
            <For
              each={groups().map(({ entryID }) => entryID)}
              fallback={
                <div class="flex flex-col">
                  <Button
                    class="flex w-full items-center justify-start gap-1 py-0.75 pl-0.75 text-row row-shade"
                    variant="ghost"
                    size="medium"
                    onClick={openSettings}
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
              {(entryID) => {
                const group = () => groups().find((current) => current.entryID === entryID);
                const mutedThreadIDs = createAsync(() => mutedThreadsQuery(entryID), {
                  initialValue: []
                });

                return (
                  <section class="flex flex-col gap-px">
                    {/* Icon centered over the rows' icons. */}
                    <h3 class="m-0 flex min-w-0 items-center gap-0.75 pl-1.5 pr-1 text-xs leading-normal font-medium text-base-400">
                      <div class="flex h-4.5 w-4.5 shrink-0 items-center justify-center">
                        <div class="i-lucide:file-text h-4 w-4 text-base-300" />
                      </div>
                      <span class="min-w-0 truncate">{group()?.entryName}</span>
                    </h3>
                    <For each={group()?.notifications}>
                      {(notification) => {
                        const details = KIND_DETAILS[notification.kind];

                        return (
                          <DropdownArea>
                            <div class="group flex w-full items-start rounded-lg pr-0.5 row-shade">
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
                                          class={clsx("h-4.5 w-4.5 text-base-400", details.icon)}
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
                                              class={clsx("h-2 w-2 text-base-500", details.icon)}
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
                                    <span class="min-w-0 truncate">{details.action}</span>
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
                                title={`${getActorName(notification)} ${details.action}`}
                                cardProps={{ class: "w-48" }}
                                items={getOptions(notification, mutedThreadIDs.latest)}
                                mobileSheetDragFromContent={false}
                                portal={false}
                                trigger={(trigger) => (
                                  <div
                                    class={clsx(
                                      "shrink-0",
                                      !trigger.opened &&
                                        "opacity-20 media-mouse:hidden media-mouse:group-hover:flex media-mouse:group-hover:opacity-100"
                                    )}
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
                        );
                      }}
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
