import { query } from "@solidjs/router";
import { client } from "#web/lib/api";

type NotificationPage = Awaited<ReturnType<typeof client.notifications.list>>;
type InboxNotification = NotificationPage["data"][number];

// shortcut: the newest 50 only; add paging if people keep more in the inbox.
const notificationsQuery = query(() => client.notifications.list({ limit: 50 }), "notifications");
const notificationSettingsQuery = query(() => {
  return client.notifications.getSettings();
}, "notification-settings");
const mutedThreadsQuery = query(async (entryID: string) => {
  return (await client.notifications.listMutedThreads({ entryID })).threadIDs;
}, "muted-threads");
const entryPeopleQuery = query(async (entryID: string) => {
  return (await client.notifications.listPeople({ entryID })).data;
}, "entry-people");

export { entryPeopleQuery, mutedThreadsQuery, notificationSettingsQuery, notificationsQuery };
export type { InboxNotification };
