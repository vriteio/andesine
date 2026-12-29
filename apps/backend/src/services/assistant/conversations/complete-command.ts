import { redis } from "#backend/lib/adapters";
import { getCommandKey, getConversationMemberID } from "#backend/lib/assistant";
import { withAuthorization } from "#backend/lib/policy";

interface CompleteCommandInput {
  callID: string;
  result: string;
}

const RESULT_TTL_SECONDS = 30;

const completeCommand = withAuthorization<CompleteCommandInput, undefined>(
  {},
  async ({ auth, input }) => {
    const key = getCommandKey(getConversationMemberID(auth), input.callID);

    await redis.set(key, input.result, { EX: RESULT_TTL_SECONDS });
  }
);

export { completeCommand };
