import { toMembershipID, toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { db } from "#backend/lib/adapters";
import { capture } from "#backend/lib/analytics";
import { COMMENT_RULES, createCommentPrompt, loadRunScope } from "#backend/lib/assistant";
import { fetchCommentThread, loadThreadNames, resolveCommentTarget } from "#backend/lib/comments";
import { assistantRunQueue, type CommentRunJobData, getThreadRunJobs } from "#backend/lib/queue";
import { Entries } from "#backend/services/entries";
import { isLimitError, runAssistant, type RunContext } from "./run";

const NEWER_REQUEST_CHECK_INTERVAL_MS = 1000;
/** The result of a run whose request the member's next run answers. */
const REPLACED = "replaced";
const MAX_REPLY_LENGTH = 10_000;
const FAILURE_REPLY = "I couldn't finish this. Mention me again to retry.";
// No billing details, as guests and visitors can see the thread.
const LIMIT_REPLY = "I can't answer, as this workspace reached its monthly limit.";

const answerComment = async (
  context: RunContext,
  job: CommentRunJobData
): Promise<typeof REPLACED | void> => {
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
  const earlierJobs = await Promise.all(
    earlierComments.map(({ id }) => assistantRunQueue.getJob(id))
  );
  const memberJobs = earlierJobs.filter((earlierJob) => earlierJob?.data.userID === userID);
  const answeredIndex = memberJobs
    .map((earlierJob) => earlierJob?.returnvalue === REPLACED)
    .lastIndexOf(false);
  const replacedIDs = memberJobs.slice(answeredIndex + 1).map((earlierJob) => earlierJob?.id);
  const requests = comments.filter(({ id }) => id === commentID || replacedIDs.includes(id));
  const isMentioned = requests.some(({ mentionIDs }) => mentionIDs.length);
  const trigger = isMentioned ? "mention" : "follow_up";
  const isPrivate = earlierComments.some((comment) => comment.private);
  const thread = { ...details, comments: [...earlierComments, comments[requestIndex]] };
  const knownIDs = comments.slice(0, requestIndex + 1).map(({ id }) => id);
  const stop = new AbortController();

  let canStop = true;

  // The run of the member's next comment answers this one too, unless this run changed something.
  const stopForNewerRequest = async () => {
    try {
      const jobs = await getThreadRunJobs(threadID);
      const hasNewerRequest = jobs.some(({ id, data }) => {
        return data.userID === userID && !knownIDs.includes(id!);
      });

      if (hasNewerRequest && canStop) stop.abort();
    } catch (error) {
      console.error("Failed to check for a newer request", { error });
    }
  };

  await stopForNewerRequest();

  if (stop.signal.aborted) return REPLACED;

  const newerRequestCheck = setInterval(stopForNewerRequest, NEWER_REQUEST_CHECK_INTERVAL_MS);

  try {
    await runAssistant({
      ...context,
      signal: AbortSignal.any([context.signal, stop.signal]),
      trigger,
      isStopped: () => stop.signal.aborted,
      onWrite: () => {
        canStop = false;
      },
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
          Entries.get({
            auth: { ...auth, assistant: run.assistant },
            id: entryID,
            format: "blocks"
          }),
          loadThreadNames(db, workspaceUUID, thread)
        ]);
        const content = createCommentPrompt({
          entry: { id: entryID, name: entry.name, blocks: entry.blocks ?? [] },
          thread,
          commentID,
          requestIDs: requests.map(({ id }) => id),
          isMentioned,
          names,
          isPrivate
        });

        return [{ role: "user", content }];
      },
      reply: async ({ text, proposal }, { client, run }) => {
        await stopForNewerRequest();
        stop.signal.throwIfAborted();
        canStop = false;
        run.assistant = { ...run.assistant, proposal };
        await client.comments.reply({ threadID, content: text.slice(0, MAX_REPLY_LENGTH) });
        capture("assistant_replied", {
          userID,
          workspaceID,
          properties: { trigger, thread_id: threadID, private: run.assistant.private }
        });
      },
      reportFailure: async (error, client) => {
        const isLimited = isLimitError(error);
        const content = isLimited ? LIMIT_REPLY : FAILURE_REPLY;

        // Else each follow-up at the limit would get the same reply.
        if (stop.signal.aborted || (isLimited && trigger === "follow_up")) return;

        await client.comments.reply({ threadID, content });
      }
    });
  } catch (error) {
    if (!stop.signal.aborted) throw error;

    return REPLACED;
  } finally {
    clearInterval(newerRequestCheck);
  }
};

export { answerComment };
