import { type AssistantConversation, type AssistantMessage } from "@andesine/contracts/entities";
import {
  assistantConversations,
  assistantMessages,
  type DatabaseClient
} from "@andesine/server/database";
import {
  toAssistantConversationID,
  toAssistantMessageID,
  toUUID
} from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import { toProposal } from "#backend/lib/comments";
import { getViewerID, isGuestAuthorization, type SessionData } from "#backend/lib/policy";

type ConversationRow = typeof assistantConversations.$inferSelect;
type MessageRow = typeof assistantMessages.$inferSelect;

// Includes the queue time; after it, the server that ran it is gone.
const MAX_RUN_AGE_MS = 15 * 60 * 1000;
const MAX_PREVIEW_LENGTH = 200;

const isRunning = ({ state, createdAt }: Pick<MessageRow, "state" | "createdAt">): boolean => {
  return state === "running" && Date.now() - createdAt.getTime() < MAX_RUN_AGE_MS;
};
const toPlainText = (answer: string): string => {
  return answer
    .replace(/\[\[[^\]]*\]\]/g, "")
    .replace(/[ \t]*\[\^(?:\[[^[\]\n]*\]|[^\]\n])*\]/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:#+|[-*>]|\d+\.)\s+/gm, "")
    .replace(/\*\*|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
};
const toConversation = (
  { id, title, updatedAt }: ConversationRow,
  answer: string | null,
  entryIDs: string[]
): AssistantConversation => ({
  id: toAssistantConversationID(id),
  title,
  preview: toPlainText(answer ?? "").slice(0, MAX_PREVIEW_LENGTH),
  entryIDs,
  updatedAt: updatedAt.toISOString()
});
const toMessage = (row: MessageRow): AssistantMessage => ({
  id: toAssistantMessageID(row.id),
  conversationID: toAssistantConversationID(row.conversationID),
  role: row.role,
  content: row.content,
  context: row.context,
  state: row.state === "running" && !isRunning(row) ? "failed" : row.state,
  steps: row.steps,
  title: row.title,
  changes: row.changes,
  proposal: row.proposal && toProposal(row.proposal),
  createdAt: row.createdAt.toISOString(),
  finishedAt: row.finishedAt?.toISOString() ?? null
});
const getConversationMemberID = (auth: SessionData): string => {
  const memberID = getViewerID(auth);

  if (!memberID || isGuestAuthorization(auth)) {
    throw new ORPCError("FORBIDDEN", { message: "Conversations are for members" });
  }

  return toUUID(memberID);
};
const findConversation = async (
  database: DatabaseClient,
  auth: SessionData,
  id: string
): Promise<ConversationRow> => {
  const [conversation] = await database
    .select()
    .from(assistantConversations)
    .where(
      and(
        eq(assistantConversations.id, toUUID(id)),
        eq(assistantConversations.workspaceID, toUUID(auth.workspaceID)),
        eq(assistantConversations.membershipID, getConversationMemberID(auth))
      )
    );

  if (!conversation) throw new ORPCError("NOT_FOUND", { message: "Conversation not found" });

  return conversation;
};
const findMessage = async (
  database: DatabaseClient,
  auth: SessionData,
  id: string
): Promise<MessageRow> => {
  const [message] = await database
    .select()
    .from(assistantMessages)
    .where(eq(assistantMessages.id, toUUID(id)));

  if (!message) throw new ORPCError("NOT_FOUND", { message: "Message not found" });

  await findConversation(database, auth, message.conversationID);

  return message;
};
/** Call it with the conversation locked, so no request can start after it. */
const assertNotRunning = async (
  database: DatabaseClient,
  conversationID: string
): Promise<void> => {
  const started = await database
    .select()
    .from(assistantMessages)
    .where(
      and(
        eq(assistantMessages.conversationID, conversationID),
        eq(assistantMessages.state, "running")
      )
    );

  if (started.some(isRunning)) {
    throw new ORPCError("CONFLICT", { message: "The assistant is still answering" });
  }
};
const getCommandKey = (memberID: string, callID: string): string => {
  return `assistant-command:${memberID}:${callID}`;
};

export {
  assertNotRunning,
  findConversation,
  findMessage,
  getCommandKey,
  getConversationMemberID,
  isRunning,
  toConversation,
  toMessage,
  toPlainText
};
