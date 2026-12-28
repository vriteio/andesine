import { assistantMessages } from "@andesine/server/database";
import { and, eq } from "drizzle-orm";
import { findConversation } from "#backend/lib/assistant";
import { withAuthorization } from "#backend/lib/policy";

const stopConversation = withAuthorization<{ id: string }, undefined>(
  {},
  async ({ auth, database, input }) => {
    const { id } = await findConversation(database, auth, input.id);

    await database
      .update(assistantMessages)
      .set({ state: "stopped", finishedAt: new Date() })
      .where(and(eq(assistantMessages.conversationID, id), eq(assistantMessages.state, "running")));
  }
);

export { stopConversation };
