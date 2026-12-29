import type {
  AssistantChange,
  AssistantContext,
  AssistantMessage,
  AssistantPromptKind
} from "@andesine/contracts/entities";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid
} from "drizzle-orm/pg-core";
import type { CommentProposalData } from "./comments";
import { memberships } from "./memberships";
import { workspaces } from "./workspaces";

const assistantPrompts = pgTable(
  "assistant_prompts",
  {
    membershipID: uuid("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    kind: text("kind").$type<AssistantPromptKind>().notNull(),
    shownAt: timestamp("shown_at", { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true })
  },
  (table) => [primaryKey({ columns: [table.membershipID, table.kind] })]
);

const assistantConversations = pgTable(
  "assistant_conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceID: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    membershipID: uuid("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Has content that other members may not see, so it can't save notes. */
    restricted: boolean("restricted").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    index("assistant_conversations_membership_idx").on(table.membershipID, table.updatedAt),
    index("assistant_conversations_workspace_id_idx").on(table.workspaceID),
    index("assistant_conversations_updated_at_idx").on(table.updatedAt)
  ]
);
const assistantMessages = pgTable(
  "assistant_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationID: uuid("conversation_id")
      .notNull()
      .references(() => assistantConversations.id, { onDelete: "cascade" }),
    role: text("role").$type<AssistantMessage["role"]>().notNull(),
    content: text("content").notNull().default(""),
    context: jsonb("context").$type<AssistantContext>(),
    state: text("state").$type<AssistantMessage["state"]>().notNull(),
    steps: jsonb("steps").$type<string[]>().notNull().default([]),
    title: text("title"),
    changes: jsonb("changes").$type<AssistantChange[]>().notNull().default([]),
    proposal: jsonb("proposal").$type<CommentProposalData>(),
    summary: text("summary"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true })
  },
  (table) => [
    index("assistant_messages_conversation_idx").on(table.conversationID, table.createdAt)
  ]
);

export { assistantConversations, assistantMessages, assistantPrompts };
