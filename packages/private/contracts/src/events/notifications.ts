import { notificationType } from "../entities/notifications";
import { id } from "../primitives/id";
import * as z from "zod";

const notificationEventType = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("notification:create"),
    recipientID: id().describe("Membership that gets the notification; only they get the event"),
    data: notificationType
  }),
  z.object({
    action: z.literal("notification:update"),
    recipientID: id().describe("Membership whose notifications were marked read or unread"),
    data: z.object({})
  })
]);
type NotificationEvent = z.infer<typeof notificationEventType>;
export { notificationEventType };
export type { NotificationEvent };
