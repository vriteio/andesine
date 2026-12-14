import { getNotificationSettings } from "./get-settings";
import { listNotifications } from "./list";
import { listMutedThreads } from "./list-muted-threads";
import { listPeople } from "./list-people";
import { markNotificationsRead } from "./mark-read";
import { muteThread } from "./mute-thread";
import { unsubscribeFromNotifications } from "./unsubscribe";
import { updateNotificationSettings } from "./update-settings";

const Notifications = {
  getSettings: getNotificationSettings,
  list: listNotifications,
  listMutedThreads,
  listPeople,
  markRead: markNotificationsRead,
  muteThread,
  unsubscribe: unsubscribeFromNotifications,
  updateSettings: updateNotificationSettings
};

export { Notifications };
