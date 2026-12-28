import { assistantConversations } from "@andesine/server/database";
import { eq } from "drizzle-orm";
import { findConversation } from "#backend/lib/assistant";
import { withAuthorization } from "#backend/lib/policy";

const deleteConversation = withAuthorization<{ id: string }, undefined>(
  {},
  async ({ auth, database, input }) => {
    const { id } = await findConversation(database, auth, input.id);

    await database.delete(assistantConversations).where(eq(assistantConversations.id, id));
  }
);

export { deleteConversation };
