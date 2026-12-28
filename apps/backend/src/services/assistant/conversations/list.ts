import { type AssistantConversation } from "@andesine/contracts/entities";
import { assistantConversations, assistantMessages } from "@andesine/server/database";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { getConversationMemberID, toConversation } from "#backend/lib/assistant";
import { withAuthorization } from "#backend/lib/policy";

const MAX_CONVERSATIONS = 50;

const listConversations = withAuthorization<object, undefined, AssistantConversation[]>(
  {},
  async ({ auth, database, workspaceID }) => {
    const answer = database
      .select({ content: assistantMessages.content })
      .from(assistantMessages)
      .where(
        and(
          eq(assistantMessages.conversationID, assistantConversations.id),
          eq(assistantMessages.role, "assistant"),
          ne(assistantMessages.content, "")
        )
      )
      .orderBy(desc(assistantMessages.createdAt))
      .limit(1)
      .as("answer");
    const entryID = sql`${assistantMessages.context} ->> 'entryID'`;
    const entries = database
      .select({
        ids: sql<
          string[] | null
        >`jsonb_agg(distinct ${entryID}) filter (where ${entryID} is not null)`.as("ids")
      })
      .from(assistantMessages)
      .where(eq(assistantMessages.conversationID, assistantConversations.id))
      .as("entries");
    const rows = await database
      .select({
        conversation: assistantConversations,
        answer: answer.content,
        entryIDs: entries.ids
      })
      .from(assistantConversations)
      .leftJoinLateral(answer, sql`true`)
      .leftJoinLateral(entries, sql`true`)
      .where(
        and(
          eq(assistantConversations.workspaceID, workspaceID),
          eq(assistantConversations.membershipID, getConversationMemberID(auth))
        )
      )
      .orderBy(desc(assistantConversations.updatedAt))
      .limit(MAX_CONVERSATIONS);

    return rows.map(({ conversation, answer, entryIDs }) => {
      return toConversation(conversation, answer, entryIDs ?? []);
    });
  }
);

export { listConversations };
