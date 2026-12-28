import { type AssistantMessage } from "@andesine/contracts/entities";
import { assistantMessages } from "@andesine/server/database";
import { asc, eq, sql } from "drizzle-orm";
import { findConversation, toMessage } from "#backend/lib/assistant";
import { withAuthorization } from "#backend/lib/policy";

const getConversation = withAuthorization<{ id: string }, undefined, AssistantMessage[]>(
  {},
  async ({ auth, database, input }) => {
    const { id } = await findConversation(database, auth, input.id);
    const messages = await database
      .select()
      .from(assistantMessages)
      .where(eq(assistantMessages.conversationID, id))
      // A request and its answer have the same time.
      .orderBy(asc(assistantMessages.createdAt), sql`${assistantMessages.role} = 'assistant'`);

    return messages.map(toMessage);
  }
);

export { getConversation };
