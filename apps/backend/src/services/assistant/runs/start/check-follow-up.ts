import { type DatabaseClient } from "@andesine/server/database";
import {
  toCommentID,
  toCommentThreadID,
  toMembershipID,
  toWorkspaceID
} from "@andesine/contracts/primitives";
import { generateUUID } from "@andesine/server/primitives";
import { generateText } from "ai";
import {
  captureGeneration,
  completionModel,
  completionModelOptions,
  createFollowUpPrompt,
  FOLLOW_UP_INSTRUCTIONS
} from "#backend/lib/assistant";
import { type CommentTarget, fetchCommentThread, loadThreadNames } from "#backend/lib/comments";

interface FollowUpInput {
  target: CommentTarget;
  assistantID: string;
  userID: string;
}

const TIMEOUT_MS = 10_000;

const isForAssistant = async (
  workspaceID: string,
  prompt: string,
  { target, userID }: FollowUpInput
): Promise<boolean> => {
  const startedAt = Date.now();
  const step = await generateText({
    model: completionModel,
    providerOptions: completionModelOptions,
    instructions: FOLLOW_UP_INSTRUCTIONS,
    prompt,
    abortSignal: AbortSignal.timeout(TIMEOUT_MS)
  });

  captureGeneration(
    {
      userID,
      workspaceID: toWorkspaceID(workspaceID),
      traceID: generateUUID(),
      sessionID: toCommentThreadID(target.threadID),
      model: completionModel.modelId,
      trigger: "follow_up_check"
    },
    { step, latency: (Date.now() - startedAt) / 1000 }
  );

  return step.text.trim().toLowerCase().startsWith("yes");
};
const checkFollowUp = async (
  database: DatabaseClient,
  workspaceID: string,
  input: FollowUpInput
): Promise<boolean> => {
  const { target } = input;
  const assistantID = toMembershipID(input.assistantID);

  if (!target.authorID) return false;

  // Only what the author sees, so without private answers to others.
  const thread = await fetchCommentThread(
    database,
    workspaceID,
    target.threadID,
    toMembershipID(target.authorID)
  );
  const isFollowed = thread.comments.some(({ authorID, mentionIDs }) => {
    return authorID === assistantID || mentionIDs.includes(assistantID);
  });

  if (!isFollowed) return false;

  const prompt = createFollowUpPrompt({
    thread,
    commentID: toCommentID(target.commentID),
    names: await loadThreadNames(database, workspaceID, thread),
    assistantID
  });

  return isForAssistant(workspaceID, prompt, input);
};

export { checkFollowUp };
