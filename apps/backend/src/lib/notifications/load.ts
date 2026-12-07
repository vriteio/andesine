import {
  comments,
  type DatabaseClient,
  entries,
  notifications,
  visitors
} from "@andesine/server/database";
import { type Notification } from "@andesine/contracts/entities";
import {
  toCommentID,
  toCommentThreadID,
  toEntryID,
  toMembershipID,
  toNotificationID,
  toVisitorID
} from "@andesine/contracts/primitives";
import { and, desc, eq, isNull, type SQL } from "drizzle-orm";

interface LoadedNotification {
  notification: Notification;
  /** UUID of the entry's collection, for access checks. */
  collectionID: string | null;
  /** Full comment text, with its mention tokens. */
  content: string | null;
}

const EXCERPT_LENGTH = 200;

/** Notifications of entries that aren't deleted, newest first. */
const loadNotifications = async (
  database: DatabaseClient,
  filters: SQL[],
  limit?: number
): Promise<LoadedNotification[]> => {
  const query = database
    .select({
      row: notifications,
      entryName: entries.name,
      collectionID: entries.collectionID,
      content: comments.content,
      visitorName: visitors.name
    })
    .from(notifications)
    .innerJoin(entries, eq(entries.id, notifications.entryID))
    .leftJoin(comments, eq(comments.id, notifications.commentID))
    .leftJoin(visitors, eq(visitors.id, notifications.visitorID))
    .where(and(isNull(entries.deletedAt), ...filters))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .$dynamic();
  const rows = await (limit === undefined ? query : query.limit(limit));

  return rows.map(({ row, entryName, collectionID, content, visitorName }) => ({
    collectionID,
    content,
    notification: {
      id: toNotificationID(row.id),
      kind: row.kind,
      entryID: toEntryID(row.entryID),
      entryName,
      threadID: row.threadID ? toCommentThreadID(row.threadID) : null,
      commentID: row.commentID ? toCommentID(row.commentID) : null,
      property: row.property,
      actorID: row.actorID ? toMembershipID(row.actorID) : null,
      visitor: row.visitorID ? { id: toVisitorID(row.visitorID), name: visitorName } : null,
      // Drops a mention token that the cut splits.
      excerpt: content?.slice(0, EXCERPT_LENGTH).replace(/@\[[^\]]*$/, "") ?? null,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString()
    }
  }));
};

export { loadNotifications };
