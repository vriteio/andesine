import { type AssistantMessage } from "@andesine/contracts/entities";
import { assistantMessages } from "@andesine/server/database";
import { claimProposal, findMessage, toMessage } from "#backend/lib/assistant";
import { withAuthorization } from "#backend/lib/policy";

const dismissInConversation = withAuthorization<{ messageID: string }, undefined, AssistantMessage>(
  {},
  async ({ auth, database, input }) => {
    const message = await findMessage(database, auth, input.messageID);
    const proposal = await claimProposal(database, assistantMessages, message.id, "dismissed");

    return toMessage({ ...message, proposal });
  }
);

export { dismissInConversation };
