import { id } from "../primitives/id";
import { visitorType } from "./shares";
import * as z from "zod";

const notificationKindType = z
  .enum([
    "mention",
    "reply",
    "thread_resolved",
    "thread_reopened",
    "suggestion_applied",
    "suggestion_rejected",
    "assigned"
  ])
  .describe(
    "mention: mentioned in a comment or the entry content; reply: a new comment in a thread you're in; thread_resolved, thread_reopened: your thread; suggestion_applied, suggestion_rejected: your suggestion; assigned: added to a people property"
  );
const notificationEmailType = z
  .enum(["all", "daily", "off"])
  .describe("all: unread notifications by email after a few minutes; daily: one digest a day");
const notificationType = z.object({
  id: id().describe("ID of the notification"),
  kind: notificationKindType,
  entryID: id().describe("ID of the entry"),
  entryName: z.string().describe("Name of the entry"),
  threadID: id().nullable().describe("ID of the comment thread, or null for the entry"),
  commentID: id().nullable().describe("ID of the comment, or null"),
  property: z.string().nullable().describe("Label of the people property, for assigned"),
  actorID: id().nullable().describe("Membership that caused the notification, or null"),
  visitor: visitorType.nullable().describe("Visitor that caused the notification, or null"),
  excerpt: z.string().nullable().describe("Start of the comment, or null"),
  readAt: z.iso.datetime().nullable().describe("Time when the notification was read"),
  createdAt: z.iso.datetime().describe("Time when the notification was created")
});

type Notification = z.infer<typeof notificationType>;
type NotificationEmail = z.infer<typeof notificationEmailType>;
type NotificationKind = z.infer<typeof notificationKindType>;

const NOTIFICATION_ACTIONS: Record<NotificationKind, string> = {
  mention: "mentioned you in",
  reply: "replied in",
  thread_resolved: "resolved your thread in",
  thread_reopened: "reopened your thread in",
  suggestion_applied: "applied your suggestion in",
  suggestion_rejected: "rejected your suggestion in",
  assigned: "added you to"
};

/** E.g. "Ann added you to Owner in Guide", for inboxes and emails. */
const getNotificationText = (notification: Notification, actorName: string): string => {
  const target =
    notification.kind === "assigned"
      ? `${notification.property} in ${notification.entryName}`
      : notification.entryName;

  return `${actorName} ${NOTIFICATION_ACTIONS[notification.kind]} ${target}`;
};

export { getNotificationText, notificationEmailType, notificationKindType, notificationType };
export type { Notification, NotificationEmail, NotificationKind };
