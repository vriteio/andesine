import { toMembershipID, toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { db } from "#backend/lib/adapters";
import { capture } from "#backend/lib/analytics";
import { COMMENT_RULES, createCommentPrompt, loadRunScope } from "#backend/lib/assistant";
import { fetchCommentThread, resolveCommentTarget } from "#backend/lib/comments";
import { loadMemberNames } from "#backend/lib/content";
import { type CommentRunJobData } from "#backend/lib/queue";
import { Entries } from "#backend/services/entries";
import { isLimitError, runAssistant, type RunContext } from "./run";

const MAX_REPLY_LENGTH = 10_000;
const FAILURE_REPLY = "I couldn't finish this. Mention me again to retry.";
// No billing details, as guests and visitors can see the thread.
const LIMIT_REPLY = "I can't answer, as this workspace reached its monthly limit.";

const answerComment = async (context: RunContext, job: CommentRunJobData): Promise<void> => {
  const { workspaceID, userID } = context;
  const { commentID, entryID, threadID } = job;
  const workspaceUUID = toUUID(workspaceID);
  const target = await resolveCommentTarget(db, workspaceUUID, commentID);

  if (!target.authorID) throw new ORPCError("FORBIDDEN");

  const memberID = toMembershipID(target.authorID);
  const { comments, ...details } = await fetchCommentThread(
    db,
    workspaceUUID,
    target.threadID,
    memberID
  );
  const requestIndex = comments.findIndex(({ id }) => id === commentID);
  // The answers that this run waited for come before its request.
  const earlierComments = comments.filter(({ onBehalfOfID }, index) => {
    return index < requestIndex || (index > requestIndex && onBehalfOfID);
  });
  const isPrivate = earlierComments.some((comment) => comment.private);
  const thread = { ...details, comments: [...earlierComments, comments[requestIndex]] };

  await runAssistant({
    ...context,
    trigger: "mention",
    loadAccess: async () => {
      const scope = await loadRunScope({
        workspaceID: workspaceUUID,
        entryID: target.entryID,
        collectionID: target.collectionID,
        memberID: toUUID(memberID)
      });

      return { ...scope, entryID, private: false };
    },
    entryID,
    threadID,
    rules: COMMENT_RULES,
    getMessages: async ({ auth, readMore, run }) => {
      if (isPrivate) await readMore();

      const [entry, names] = await Promise.all([
        Entries.get({ auth: { ...auth, assistant: run.assistant }, id: entryID, format: "blocks" }),
        loadMemberNames(
          db,
          workspaceUUID,
          thread.comments.flatMap(({ authorID, mentionIDs }) => [
            ...(authorID ? [authorID] : []),
            ...mentionIDs
          ])
        )
      ]);
      const content = createCommentPrompt({
        entry: { id: entryID, name: entry.name, blocks: entry.blocks ?? [] },
        thread,
        commentID,
        names,
        isPrivate
      });

      return [{ role: "user", content }];
    },
    reply: async ({ text, proposal }, { client, run }) => {
      run.assistant = { ...run.assistant, proposal };
      await client.comments.reply({ threadID, content: text.slice(0, MAX_REPLY_LENGTH) });
      capture("assistant_replied", {
        userID,
        workspaceID,
        properties: { trigger: "mention", thread_id: threadID, private: run.assistant.private }
      });
    },
    reportFailure: async (error, client) => {
      const content = isLimitError(error) ? LIMIT_REPLY : FAILURE_REPLY;

      await client.comments.reply({ threadID, content });
    }
  });
};

export { answerComment };
