import { type AssistantRunJobData } from "#backend/lib/queue";
import { answerComment } from "./comment";
import { answerConversation, type ConversationRunContext } from "./conversation";

interface ExecuteRunInput extends Omit<
  ConversationRunContext,
  "runID" | "sessionID" | "workspaceID" | "userID"
> {
  job: AssistantRunJobData;
}

const executeRun = async ({ job, onMessage, onCommand, ...input }: ExecuteRunInput) => {
  const { runID, workspaceID, userID } = job;
  const sessionID = job.kind === "comment" ? job.threadID : job.conversationID;
  const context = { ...input, runID, sessionID, workspaceID, userID };

  if (job.kind === "comment") return answerComment(context, job);

  return answerConversation({ ...context, onMessage, onCommand }, job);
};

export { executeRun };
