import { memberships, notifications, users, workspaces } from "@andesine/server/database";
import { getNotificationText, type Notification } from "@andesine/contracts/entities";
import { MENTION_PATTERN } from "@andesine/document";
import { toWorkspaceID } from "@andesine/contracts/primitives";
import { and, eq, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db, sendEmail } from "#backend/lib/adapters";
import { config } from "#backend/lib/config";
import { loadMemberNames } from "#backend/lib/content";
import { loadNotifications } from "./load";
import { type AuthorizedCollectionTree } from "#backend/lib/policy";
import { canReadEntry, loadReaderAuthorizations } from "./readers";
import { createUnsubscribeURL } from "./unsubscribe";

interface Recipient {
  id: string;
  workspaceID: string;
  guest: boolean;
  email: string;
  workspaceName: string;
}

const DELIVERY_INTERVAL_MS = 60_000;
const BATCH_DELAY_MS = 5 * 60_000;
const DIGEST_DELAY_MS = 24 * 3600_000;
const RETENTION_MS = 30 * 24 * 3600_000;
const RECIPIENTS_PER_RUN = 100;
const ITEMS_PER_EMAIL = 50;

let deliveryInterval: NodeJS.Timeout | undefined;
let deliveryRun: Promise<void> | undefined;

const getItemLink = (notification: Notification, workspaceID: string): string => {
  const url = new URL(
    `/${toWorkspaceID(workspaceID)}/${notification.entryID}`,
    config.PUBLIC_APP_URL
  );

  if (notification.threadID) url.searchParams.set("thread", notification.threadID);

  return url.toString();
};
/** Claims the recipient's unread, unsent notifications and emails those they can still read. */
const deliverToRecipient = async (
  recipient: Recipient,
  authorization: AuthorizedCollectionTree | undefined
): Promise<void> => {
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
      `/${toWorkspaceID(recipient.workspaceID)}/settings/${recipient.guest ? "personal" : "workspace"}`,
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
        total: readable.length,
        items: readable.slice(0, ITEMS_PER_EMAIL).map(({ notification }) => ({
          text: getNotificationText(
            notification,
            names.get(notification.actorID ?? "") ?? notification.visitor?.name ?? "Someone"
          ),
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
const loadDueRecipients = (now: number): Promise<Recipient[]> => {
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

  return db
    .selectDistinct({
      id: memberships.id,
      workspaceID: memberships.workspaceID,
      guest: sql<boolean>`${memberships.kind} = 'guest'`,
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
};
const loadBatchAuthorizations = async (
  recipients: Recipient[]
): Promise<Map<string, AuthorizedCollectionTree>> => {
  const ids = recipients.map(({ id }) => id);
  const workspaceIDs = new Set(recipients.map(({ workspaceID }) => workspaceID));
  // Each workspace loads only its own memberships of the IDs.
  const loaded = await Promise.all(
    [...workspaceIDs].map((workspaceID) => loadReaderAuthorizations(workspaceID, ids))
  );

  return new Map(loaded.flatMap((authorizations) => [...authorizations]));
};
const deliverNotifications = async (): Promise<void> => {
  const now = Date.now();

  let recipients: Recipient[];

  // Repeats while batches are full; claimed recipients leave the query.
  do {
    recipients = await loadDueRecipients(now);

    const authorizations = await loadBatchAuthorizations(recipients);

    for (const recipient of recipients) {
      // Stops on shutdown; unclaimed recipients wait for the next run.
      if (!deliveryInterval) break;

      await deliverToRecipient(recipient, authorizations.get(recipient.id));
    }
  } while (recipients.length === RECIPIENTS_PER_RUN && deliveryInterval);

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
/** Emails unread notifications in batches on every instance; claims prevent duplicates. */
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
