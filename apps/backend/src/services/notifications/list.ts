import { entries, notifications } from "@andesine/server/database";
import { type Notification } from "@andesine/contracts/entities";
import { DEFAULT_PAGE_SIZE } from "@andesine/contracts/limits";
import { toUUID } from "@andesine/contracts/primitives";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { type Page } from "#backend/lib/api/pagination";
import { canReadEntry, getRecipientID, loadNotifications } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

interface ListNotificationsInput {
  unread?: boolean;
  cursor?: string;
  limit?: number;
}
interface NotificationPage extends Page<Notification> {
  unreadCount: number;
}

const UNREAD_COUNT_LIMIT = 1000;

const listNotifications = withAuthorization<ListNotificationsInput, undefined, NotificationPage>(
  { tree: true },
  async ({ auth, authorization, database, input, workspaceID }) => {
    const limit = input.limit ?? DEFAULT_PAGE_SIZE;
    const recipient = and(
      eq(notifications.workspaceID, workspaceID),
      eq(notifications.recipientID, getRecipientID(auth))
    )!;
    const filters = [recipient];
    // Entries the person can no longer read keep their notifications, hidden.
    const canRead = ({ collectionID }: { collectionID: string | null }) => {
      return canReadEntry(authorization, collectionID);
    };

    if (input.unread !== undefined) {
      filters.push(input.unread ? isNull(notifications.readAt) : isNotNull(notifications.readAt));
    }

    if (input.cursor) {
      filters.push(
        sql`(${notifications.createdAt}, ${notifications.id}) < (select previous.created_at, previous.id from notifications previous where previous.id = ${toUUID(input.cursor)})`
      );
    }

    const rows = await loadNotifications(database, filters, limit + 1);
    const page = rows.slice(0, limit);
    // From unfiltered rows, so pages don't skip notifications.
    const nextCursor = rows.length > limit ? page[page.length - 1].notification.id : null;
    const unread = await database
      .select({ collectionID: entries.collectionID })
      .from(notifications)
      .innerJoin(entries, eq(entries.id, notifications.entryID))
      .where(and(recipient, isNull(notifications.readAt), isNull(entries.deletedAt)))
      .limit(UNREAD_COUNT_LIMIT);

    return {
      data: page.filter(canRead).map(({ notification }) => notification),
      pagination: { hasMore: nextCursor !== null, nextCursor },
      unreadCount: unread.filter(canRead).length
    };
  }
);

export { listNotifications };
