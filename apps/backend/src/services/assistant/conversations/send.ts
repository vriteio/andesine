import {
  type AssistantCommand,
  type AssistantContext,
  type AssistantMessage
} from "@andesine/contracts/entities";
import {
  assistantConversations,
  assistantMessages,
  type DatabaseClient,
  memberships,
  workspaces
} from "@andesine/server/database";
import { generateUUID } from "@andesine/server/primitives";
import { toAssistantConversationID, toAssistantMessageID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "#backend/lib/adapters";
import {
  assertNotRunning,
  findConversation,
  getConversationMemberID,
  isAssistantConfigured,
  isRunning,
  toMessage,
  toPlainText
} from "#backend/lib/assistant";
import { type SessionData, withAuthorization } from "#backend/lib/policy";
import { assistantRunQueue } from "#backend/lib/queue";
import { enforceRateLimit, RATE_LIMITS } from "#backend/lib/security";

interface SendMessageInput {
  id?: string;
  content: string;
  context: AssistantContext;
  clientID: string;
  commands: AssistantCommand[];
}

const MAX_TITLE_LENGTH = 100;
const MAX_MEMBER_RUNS = 3;

/** Locks the member, so requests sent at once are all counted. */
const assertRunAvailable = async (database: DatabaseClient, memberID: string): Promise<void> => {
  await database
    .select({ id: memberships.id })
    .from(memberships)
    .where(eq(memberships.id, memberID))
    .for("no key update");

  const started = await database
    .select({ state: assistantMessages.state, createdAt: assistantMessages.createdAt })
    .from(assistantMessages)
    .innerJoin(
      assistantConversations,
      eq(assistantConversations.id, assistantMessages.conversationID)
    )
    .where(
      and(eq(assistantConversations.membershipID, memberID), eq(assistantMessages.state, "running"))
    );

  if (started.filter(isRunning).length >= MAX_MEMBER_RUNS) {
    throw new ORPCError("TOO_MANY_REQUESTS", {
      message: "The assistant is still answering your other requests. Try again when one is done."
    });
  }
};

/** Locks a conversation, so two requests can't run in it at once. */
const openConversation = async (
  database: DatabaseClient,
  auth: SessionData,
  workspaceID: string,
  { id, content }: SendMessageInput
): Promise<string> => {
  if (!id) {
    const [created] = await database
      .insert(assistantConversations)
      .values({
        workspaceID,
        membershipID: getConversationMemberID(auth),
        title: toPlainText(content).slice(0, MAX_TITLE_LENGTH)
      })
      .returning({ id: assistantConversations.id });

    return created.id;
  }

  const conversation = await findConversation(database, auth, id);

  await database
    .update(assistantConversations)
    .set({ updatedAt: new Date() })
    .where(eq(assistantConversations.id, conversation.id));

  await assertNotRunning(database, conversation.id);

  return conversation.id;
};
/** Old proposals can be outdated once the schema changes. */
const dismissSchemaProposals = (database: DatabaseClient, conversationID: string) => {
  const { proposal } = assistantMessages;

  return database
    .update(assistantMessages)
    .set({ proposal: sql`jsonb_set(${proposal}, '{state}', '"dismissed"')` })
    .where(
      and(
        eq(assistantMessages.conversationID, conversationID),
        sql`${proposal}->>'state' = 'open'`,
        sql`${proposal}->'changes' @> '[{"tool": "set_schema"}]'`
      )
    )
    .returning();
};
/** Without message IDs, deletes the whole conversation. */
const deleteRequest = async (conversationID: string, messageIDs?: string[]): Promise<void> => {
  if (messageIDs) {
    await db.delete(assistantMessages).where(inArray(assistantMessages.id, messageIDs));
  } else {
    await db.delete(assistantConversations).where(eq(assistantConversations.id, conversationID));
  }
};
const sendMessage = withAuthorization<SendMessageInput, undefined, AssistantMessage[]>(
  {},
  async ({ auth, database, input, workspaceID }) => {
    const memberID = getConversationMemberID(auth);
    const [workspace] = await database
      .select({ assistantEnabled: workspaces.assistantEnabled })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceID));

    if (!isAssistantConfigured || !workspace?.assistantEnabled) {
      throw new ORPCError("FORBIDDEN", { message: "The assistant isn't available" });
    }

    await enforceRateLimit({
      scope: "assistant-conversation",
      key: memberID,
      limit: RATE_LIMITS.assistantConversation,
      message: "Too many requests to the assistant. Try again in a minute."
    });

    const { dismissed, added } = await db.transaction(async (transaction) => {
      await assertRunAvailable(transaction, memberID);

      const conversationID = await openConversation(transaction, auth, workspaceID, input);
      const dismissed = await dismissSchemaProposals(transaction, conversationID);
      const added = await transaction
        .insert(assistantMessages)
        .values([
          {
            conversationID,
            role: "user",
            content: input.content,
            context: input.context,
            state: "done"
          },
          { conversationID, role: "assistant", state: "running" }
        ])
        .returning();

      return { dismissed, added };
    });
    const answer = added.find(({ role }) => role === "assistant")!;

    try {
      await assistantRunQueue.add("run", {
        kind: "conversation",
        runID: generateUUID(),
        workspaceID: auth.workspaceID,
        userID: auth.session!.userID,
        memberID: auth.session!.memberID,
        conversationID: toAssistantConversationID(answer.conversationID),
        messageID: toAssistantMessageID(answer.id),
        clientID: input.clientID,
        commands: input.commands
      });
    } catch (error) {
      // Without a run, the answer would block the conversation.
      await deleteRequest(answer.conversationID, input.id ? added.map(({ id }) => id) : undefined);

      throw error;
    }

    return [...dismissed, ...added].map(toMessage);
  }
);

export { sendMessage };
