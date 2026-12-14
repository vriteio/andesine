import { emitNotificationEvent } from "#backend/events";
import { getUserAuthorization } from "#backend/lib/policy";
import { authorized } from "#backend/lib/transport/middleware/authorized";
import { Notifications } from "#backend/services/notifications";
import { api } from "./implement";

const handlers = api.notifications;
const authorizedHandlers = handlers.use(authorized);
const notificationsRouter = handlers.router({
  list: authorizedHandlers.list.handler(({ context, input }) => {
    return Notifications.list({ ...input, auth: context.auth });
  }),
  markRead: authorizedHandlers.markRead.handler(async ({ context, input }) => {
    await Notifications.markRead({ ...input, auth: context.auth });
    emitNotificationEvent(context.auth.workspaceID, {
      action: "notification:update",
      recipientID: getUserAuthorization(context.auth)!.memberID,
      data: {}
    });
  }),
  getSettings: authorizedHandlers.getSettings.handler(({ context }) => {
    return Notifications.getSettings({ auth: context.auth });
  }),
  updateSettings: authorizedHandlers.updateSettings.handler(({ context, input }) => {
    return Notifications.updateSettings({ ...input, auth: context.auth });
  }),
  listPeople: authorizedHandlers.listPeople.handler(({ context, input }) => {
    return Notifications.listPeople({ ...input, auth: context.auth });
  }),
  listMutedThreads: authorizedHandlers.listMutedThreads.handler(({ context, input }) => {
    return Notifications.listMutedThreads({ ...input, auth: context.auth });
  }),
  muteThread: authorizedHandlers.muteThread.handler(({ context, input }) => {
    return Notifications.muteThread({ ...input, auth: context.auth });
  }),
  unsubscribe: handlers.unsubscribe.handler(({ input }) => {
    return Notifications.unsubscribe({ token: input.query.token });
  })
});

export { notificationsRouter };
