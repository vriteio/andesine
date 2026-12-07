import { type NotificationEvent } from "@andesine/contracts/events";
import { emitEvent, type EmitEvent } from "#backend/lib/messaging";

declare module "#backend/lib/messaging/events" {
  interface Events {
    [notificationEvent: `${string}:notifications`]: NotificationEvent;
  }
}

const emitNotificationEvent: EmitEvent<{
  [workspaceID: string]: NotificationEvent;
}> = (workspaceID, event) => {
  emitEvent(`${workspaceID}:notifications`, event);
};

export { emitNotificationEvent };
