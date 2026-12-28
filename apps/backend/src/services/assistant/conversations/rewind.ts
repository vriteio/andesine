import { assistantConversations, assistantMessages } from "@andesine/server/database";
import { ORPCError } from "@orpc/server";
import { and, eq, gte } from "drizzle-orm";
import { assertNotRunning, findMessage } from "#backend/lib/assistant";
import { withAuthorization } from "#backend/lib/policy";

const rewindConversation = withAuthorization<{ messageID: string }, undefined>(
  { transaction: "atomic" },
  async ({ auth, database, input }) => {
    const { conversationID, createdAt, role } = await findMessage(database, auth, input.messageID);

    if (role !== "user") {
      throw new ORPCError("BAD_REQUEST", { message: "Only requests can be rewound" });
    }

    await database
      .select({ id: assistantConversations.id })
      .from(assistantConversations)
      .where(eq(assistantConversations.id, conversationID))
      .for("update");
    await assertNotRunning(database, conversationID);
    await database
      .delete(assistantMessages)
      .where(
        and(
          eq(assistantMessages.conversationID, conversationID),
          gte(assistantMessages.createdAt, createdAt)
        )
      );

    const remaining = await database
      .select({ id: assistantMessages.id })
      .from(assistantMessages)
      .where(eq(assistantMessages.conversationID, conversationID))
      .limit(1);

    if (remaining.length) return;

    await database
      .delete(assistantConversations)
      .where(eq(assistantConversations.id, conversationID));
  }
);

export { rewindConversation };
