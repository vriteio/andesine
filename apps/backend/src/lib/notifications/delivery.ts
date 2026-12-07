import { memberships, notifications, users, workspaces } from "@andesine/server/database";
import { type Notification } from "@andesine/contracts/entities";
import { toWorkspaceID } from "@andesine/contracts/primitives";
import { and, eq, inArray, isNull, lt, lte, or } from "drizzle-orm";
import { db, sendEmail } from "#backend/lib/adapters";
import { MENTION_PATTERN } from "#backend/lib/comments";
import { config } from "#backend/lib/config";
import { loadMemberNames } from "#backend/lib/content";
import { loadNotifications } from "./load";
import { canReadEntry, loadReaderAuthorizations } from "./readers";
import { createUnsubscribeURL } from "./unsubscribe";

interface Recipient {
  id: string;
  workspaceID: string;
  email: string;
  workspaceName: string;
}

const DELIVERY_INTERVAL_MS = 60_000;
const BATCH_DELAY_MS = 5 * 60_000;
const DIGEST_DELAY_MS = 24 * 3600_000;
const RETENTION_MS = 30 * 24 * 3600_000;
const RECIPIENTS_PER_RUN = 100;
const ACTIONS: Record<Notification["kind"], string> = {
  mention: "mentioned you in",
  reply: "replied in",
  thread_resolved: "resolved your thread in",
  thread_reopened: "reopened your thread in",
  suggestion_applied: "applied your suggestion in",
  suggestion_rejected: "rejected your suggestion in",
  assigned: "added you to"
};

let deliveryInterval: NodeJS.Timeout | undefined;
let deliveryRun: Promise<void> | undefined;

const getItemText = (notification: Notification, names: Map<string, string>): string => {
  const actor = names.get(notification.actorID ?? "") ?? notification.visitor?.name ?? "Someone";
  const target =
    notification.kind === "assigned"
      ? `${notification.property} in ${notification.entryName}`
      : notification.entryName;

  return `${actor} ${ACTIONS[notification.kind]} ${target}`;
};
const getItemLink = (notification: Notification, workspaceID: string): string => {
  const url = new URL(
    `/${toWorkspaceID(workspaceID)}/${notification.entryID}`,
    config.PUBLIC_APP_URL
  );

  if (notification.threadID) url.searchParams.set("thread", notification.threadID);

  return url.toString();
};
/** Claims the recipient's unread, unsent notifications and emails those they can still read. */
const deliverToRecipient = async (recipient: Recipient): Promise<void> => {
  const claimed = await db
    .update(notifications)
    .set({ emailedAt: new Date() })
    .where(
      and(
        eq(notifications.recipientID, recipient.id),
        isNull(notifications.emailedAt),
        isNull(notifications.readAt)
      )
    )
    .returning({ id: notifications.id });

  if (!claimed.length) return;

  try {
    const authorizations = await loadReaderAuthorizations(recipient.workspaceID, [recipient.id]);
    const authorization = authorizations.get(recipient.id);
    const loaded = await loadNotifications(db, [
      inArray(
        notifications.id,
        claimed.map(({ id }) => id)
      )
    ]);
    const readable = authorization
      ? loaded.filter(({ collectionID }) => canReadEntry(authorization, collectionID))
      : [];

    if (!readable.length) return;

    const mentionedIDs = readable.flatMap(({ content }) => {
      return [...(content ?? "").matchAll(MENTION_PATTERN)].map(([, id]) => id);
    });
    const actorIDs = readable.flatMap(({ notification }) => {
      return notification.actorID ? [notification.actorID] : [];
    });
    const names = await loadMemberNames(db, recipient.workspaceID, [...actorIDs, ...mentionedIDs]);
    const unsubscribeURL = createUnsubscribeURL(recipient.id, config.PUBLIC_API_URL);
    const settingsURL = new URL(
      `/${toWorkspaceID(recipient.workspaceID)}/settings/personal`,
      config.PUBLIC_APP_URL
    );

    await sendEmail(
      recipient.email,
      "notifications",
      {
        workspaceName: recipient.workspaceName,
        settingsLink: settingsURL.toString(),
        // Links open with GET, so the app's page confirms with a POST.
        unsubscribeLink: createUnsubscribeURL(recipient.id, config.PUBLIC_APP_URL),
        items: readable.map(({ notification }) => ({
          text: getItemText(notification, names),
          excerpt: notification.excerpt?.replace(MENTION_PATTERN, (_, id: string) => {
            return `@${names.get(id) ?? "someone"}`;
          }),
          link: getItemLink(notification, recipient.workspaceID)
        }))
      },
      {
        "List-Unsubscribe": `<${unsubscribeURL}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
      }
    );
  } catch (error) {
    // Not retried, so a failing address can't block the others; the inbox keeps them.
    console.error("Failed to email notifications", { error });
  }
};
const deliverNotifications = async (): Promise<void> => {
  const now = Date.now();
  const isDue = or(
    and(
      eq(memberships.notificationEmail, "all"),
      lte(notifications.createdAt, new Date(now - BATCH_DELAY_MS))
    ),
    and(
      eq(memberships.notificationEmail, "daily"),
      lte(notifications.createdAt, new Date(now - DIGEST_DELAY_MS))
    )
  );
  const recipients = await db
    .selectDistinct({
      id: memberships.id,
      workspaceID: memberships.workspaceID,
      email: users.email,
      workspaceName: workspaces.name
    })
    .from(notifications)
    .innerJoin(memberships, eq(memberships.id, notifications.recipientID))
    .innerJoin(users, eq(users.id, memberships.userID))
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceID))
    .where(
      and(
        isNull(notifications.emailedAt),
        isNull(notifications.readAt),
        isNull(memberships.deactivatedAt),
        isNull(workspaces.deletingAt),
        isDue
      )
    )
    .limit(RECIPIENTS_PER_RUN);

  for (const recipient of recipients) await deliverToRecipient(recipient);

  await db.delete(notifications).where(lt(notifications.createdAt, new Date(now - RETENTION_MS)));
};
const runNotificationDelivery = (): void => {
  if (deliveryRun) return;

  deliveryRun = deliverNotifications()
    .catch((error) => {
      console.error("Notification delivery failed", { error });
    })
    .finally(() => {
      deliveryRun = undefined;
    });
};
/** Emails unread notifications in batches, on every backend instance; claims keep them single. */
const startNotificationDelivery = (): void => {
  if (deliveryInterval) return;

  deliveryInterval = setInterval(runNotificationDelivery, DELIVERY_INTERVAL_MS);
  deliveryInterval.unref();
};
const stopNotificationDelivery = async (): Promise<void> => {
  if (deliveryInterval) clearInterval(deliveryInterval);

  deliveryInterval = undefined;
  await deliveryRun;
};

export { startNotificationDelivery, stopNotificationDelivery };
