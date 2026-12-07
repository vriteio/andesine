import { notificationType } from "../entities/notifications";
import { id } from "../primitives/id";
import * as z from "zod";

const notificationEventType = z.object({
  action: z.literal("notification:create"),
  recipientID: id().describe("Membership that gets the notification; only they get the event"),
  data: notificationType
});
type NotificationEvent = z.infer<typeof notificationEventType>;
export { notificationEventType };
export type { NotificationEvent };
