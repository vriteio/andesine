import type { NotificationEmail } from "@andesine/contracts/entities";
import { createMutation } from "@tanstack/solid-query";
import { query, revalidate } from "@solidjs/router";
import { client } from "#web/lib/api";
import { useNotify } from "#web/context/notifications";

interface MuteThreadInput {
  entryID: string;
  threadID: string;
  muted: boolean;
}

type MarkReadInput = Parameters<typeof client.notifications.markRead>[0];
type NotificationPage = Awaited<ReturnType<typeof client.notifications.list>>;
type InboxNotification = NotificationPage["data"][number];

const EMAIL_OPTIONS = [
  { value: "all", label: "Right away" },
  { value: "daily", label: "Daily summary" },
  { value: "off", label: "Off" }
];
// shortcut: the newest 50 only; add paging if people keep more in the inbox.
const notificationsQuery = query(async (unread: boolean): Promise<NotificationPage | null> => {
  // Null when the inbox can't load, so it shows empty, not the app's error page.
  return client.notifications.list({ limit: 50, unread }).catch((error: unknown) => {
    console.error(error);
    return null;
  });
}, "notifications");
const notificationSettingsQuery = query(() => {
  return client.notifications.getSettings();
}, "notification-settings");
const mutedThreadsQuery = query(async (entryID: string): Promise<string[]> => {
  return client.notifications
    .listMutedThreads({ entryID })
    .then(({ threadIDs }) => threadIDs)
    .catch(() => []);
}, "muted-threads");
const entryPeopleQuery = query(async (entryID: string) => {
  return client.notifications
    .listPeople({ entryID })
    .then(({ data }) =>
      data.map(({ image, ...person }) => ({ ...person, image: image ?? undefined }))
    )
    .catch(() => []);
}, "entry-people");

const useMarkReadMutation = () => {
  const notify = useNotify();

  return createMutation(() => ({
    // The server's update event reloads the inbox.
    mutationFn: (input: MarkReadInput) => client.notifications.markRead(input),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to update notifications" });
    }
  }));
};
const useMuteThreadMutation = () => {
  const notify = useNotify();

  return createMutation(() => ({
    mutationFn: ({ threadID, muted }: MuteThreadInput) => {
      return client.notifications.muteThread({ threadID, muted });
    },
    onSuccess: (_, { entryID }) => revalidate(mutedThreadsQuery.keyFor(entryID)),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to change the thread's notifications" });
    }
  }));
};
const useNotificationEmailMutation = () => {
  const notify = useNotify();

  return createMutation(() => ({
    mutationFn: (email: NotificationEmail) => client.notifications.updateSettings({ email }),
    onSuccess: () => revalidate(notificationSettingsQuery.key),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to change the notification settings" });
    }
  }));
};

export {
  EMAIL_OPTIONS,
  entryPeopleQuery,
  mutedThreadsQuery,
  notificationSettingsQuery,
  notificationsQuery,
  useMarkReadMutation,
  useMuteThreadMutation,
  useNotificationEmailMutation
};
export type { InboxNotification };
