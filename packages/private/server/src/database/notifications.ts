import { notificationKindType } from "@andesine/contracts/entities";
import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import { comments, commentThreads } from "./comments";
import { entries } from "./entries";
import { memberships } from "./memberships";
import { visitors } from "./shares";

const notificationKindEnum = pgEnum("notification_kind", notificationKindType.enum);

const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceID: uuid("workspace_id").notNull(),
    recipientID: uuid("recipient_id").notNull(),
    kind: notificationKindEnum("kind").notNull(),
    actorID: uuid("actor_id"),
    visitorID: uuid("visitor_id").references(() => visitors.id, { onDelete: "set null" }),
    entryID: uuid("entry_id").notNull(),
    threadID: uuid("thread_id").references(() => commentThreads.id, { onDelete: "cascade" }),
    commentID: uuid("comment_id").references(() => comments.id, { onDelete: "cascade" }),
    property: text("property"),
    readAt: timestamp("read_at", { withTimezone: true }),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    foreignKey({
      name: "notifications_workspace_recipient_fk",
      columns: [table.workspaceID, table.recipientID],
      foreignColumns: [memberships.workspaceID, memberships.id]
    }).onDelete("cascade"),
    foreignKey({
      name: "notifications_actor_fk",
      columns: [table.actorID],
      foreignColumns: [memberships.id]
    }).onDelete("set null"),
    foreignKey({
      name: "notifications_workspace_entry_fk",
      columns: [table.workspaceID, table.entryID],
      foreignColumns: [entries.workspaceID, entries.id]
    }).onDelete("cascade"),
    index("notifications_recipient_created_idx").on(table.recipientID, table.createdAt),
    index("notifications_created_at_idx").on(table.createdAt),
    index("notifications_unsent_idx")
      .on(table.createdAt)
      .where(sql`${table.emailedAt} is null and ${table.readAt} is null`),
    index("notifications_thread_id_idx").on(table.threadID),
    // One per comment, kind and person, so edits and retries don't repeat them.
    uniqueIndex("notifications_comment_recipient_kind_idx")
      .on(table.commentID, table.recipientID, table.kind)
      .where(sql`${table.commentID} is not null`),
    index("notifications_entry_id_idx").on(table.entryID),
    index("notifications_actor_id_idx").on(table.actorID),
    index("notifications_visitor_id_idx").on(table.visitorID)
  ]
);
const commentThreadMutes = pgTable(
  "comment_thread_mutes",
  {
    threadID: uuid("thread_id")
      .notNull()
      .references(() => commentThreads.id, { onDelete: "cascade" }),
    membershipID: uuid("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" })
  },
  (table) => [
    primaryKey({ columns: [table.membershipID, table.threadID] }),
    index("comment_thread_mutes_thread_id_idx").on(table.threadID)
  ]
);

export { commentThreadMutes, notificationKindEnum, notifications };
