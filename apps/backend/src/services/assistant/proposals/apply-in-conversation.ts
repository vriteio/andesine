import { type AssistantMessage } from "@andesine/contracts/entities";
import { assistantMessages } from "@andesine/server/database";
import { eq } from "drizzle-orm";
import { applyChanges, claimProposal, findMessage, toMessage } from "#backend/lib/assistant";
import { withAuthorization } from "#backend/lib/policy";

interface ApplyInConversationInput {
  messageID: string;
  cookie: string;
  fetch: typeof fetch;
}

const applyInConversation = withAuthorization<
  ApplyInConversationInput,
  undefined,
  AssistantMessage
>({}, async ({ auth, database, input }) => {
  const message = await findMessage(database, auth, input.messageID);
  const proposal = await claimProposal(database, assistantMessages, message.id, "applying");

  await applyChanges({
    auth,
    proposal,
    cookie: input.cookie,
    fetch: input.fetch,
    save: () => {
      return database
        .update(assistantMessages)
        .set({ proposal })
        .where(eq(assistantMessages.id, message.id));
    }
  });

  return toMessage({ ...message, proposal });
});

export { applyInConversation };
