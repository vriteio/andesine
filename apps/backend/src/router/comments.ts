import { type CommentThread } from "@andesine/contracts/entities";
import { emitCommentThreadEvent } from "#backend/events";
import { capture, trackEvent } from "#backend/lib/analytics";
import { hideProposals } from "#backend/lib/comments";
import { getActorMemberID, getViewerID, type SessionData } from "#backend/lib/policy";
import { enforceRateLimit, RATE_LIMITS } from "#backend/lib/security";
import { authorized } from "#backend/lib/transport/middleware/authorized";
import { getInProcessFetch } from "#backend/lib/transport/assistant";
import { Assistant } from "#backend/services/assistant";
import { Comments } from "#backend/services/comments";
import { api } from "./implement";

const emitThreadUpdate = (
  auth: SessionData,
  thread: CommentThread,
  recipientID?: string
): CommentThread => {
  emitCommentThreadEvent(auth.workspaceID, {
    action: "comment-thread:update",
    memberID: getActorMemberID(auth),
    recipientID,
    data: thread
  });

  return auth.visitor ? hideProposals(thread) : thread;
};
const trackComment = (auth: SessionData, thread: CommentThread, reply: boolean) => {
  if (auth.assistant && !reply && thread.suggestion) {
    capture("assistant_suggestion_created", {
      userID: auth.session?.userID,
      workspaceID: auth.workspaceID,
      properties: { thread_id: thread.id }
    });
  }

  trackEvent("comment_created", auth, {
    reply,
    suggestion: !reply && thread.suggestion !== null,
    thread_id: thread.id
  });
};
const trackResolved = (auth: SessionData, thread: CommentThread, reason: string) => {
  trackEvent("comment_thread_resolved", auth, {
    reason,
    suggestion: thread.suggestion !== null,
    author: thread.comments[0]?.onBehalfOfID ? "assistant" : "person",
    thread_id: thread.id
  });
};
/** Failures keep the comment. */
const startAssistant = async (auth: SessionData, threadID: string, commentID: string) => {
  try {
    const trigger = await Assistant.runs.start({ auth, commentID });

    if (!trigger) return;

    trackEvent(trigger === "mention" ? "assistant_mentioned" : "assistant_followed_up", auth, {
      thread_id: threadID
    });
  } catch (error) {
    // The whole error can have the prompt.
    console.error("Failed to start an assistant run", { error: String(error) });
  }
};
const askAssistant = async (auth: SessionData, thread: CommentThread): Promise<void> => {
  const memberID = getViewerID(auth);
  const comment = thread.comments.filter(({ authorID }) => authorID === memberID).pop();

  // Most threads never have the assistant.
  const canInvolveAssistant = thread.comments.some(({ mentionIDs, onBehalfOfID }) => {
    return mentionIDs.length || onBehalfOfID;
  });

  if (!comment || !canInvolveAssistant) return;

  const start = startAssistant(auth, thread.id, comment.id);

  // Without mentions, a model check runs first, which the reply doesn't wait for.
  if (comment.mentionIDs.length) await start;
};
// Against spam through public links; per IP for the share, so one visitor can't block the others.
const limitVisitorWrites = async (auth: SessionData, headers?: Headers) => {
  if (!auth.visitor) return;

  const message = "Too many comments. Try again later.";

  await enforceRateLimit({
    scope: "visitor-writes",
    key: auth.visitor.visitorID,
    limit: RATE_LIMITS.visitorWrites,
    message
  });
  await enforceRateLimit({
    scope: "visitor-writes-share",
    key: `${auth.visitor.shareID}:${headers?.get("x-client-ip")}`,
    limit: RATE_LIMITS.visitorWritesPerShare,
    message
  });
};
const handlers = api.comments;
const authorizedHandlers = handlers.use(authorized);
const commentsRouter = handlers.router({
  list: authorizedHandlers.list.handler(({ context, input }) => {
    const onChange = (thread: CommentThread) => emitThreadUpdate(context.auth, thread);

    return Comments.list({ ...input, auth: context.auth, onChange });
  }),
  createThread: authorizedHandlers.createThread.handler(async ({ context, input }) => {
    await limitVisitorWrites(context.auth, context.reqHeaders);

    const thread = await Comments.createThread({ ...input, auth: context.auth });

    trackComment(context.auth, thread, false);
    emitThreadUpdate(context.auth, thread);
    await askAssistant(context.auth, thread);

    return thread;
  }),
  reply: authorizedHandlers.reply.handler(async ({ context, input }) => {
    await limitVisitorWrites(context.auth, context.reqHeaders);

    const thread = await Comments.reply({ ...input, auth: context.auth });

    trackComment(context.auth, thread, true);

    const visible = emitThreadUpdate(
      context.auth,
      thread,
      context.auth.assistant?.private ? context.auth.session?.memberID : undefined
    );

    await askAssistant(context.auth, thread);

    return visible;
  }),
  suggest: authorizedHandlers.suggest.handler(async ({ context, input }) => {
    await limitVisitorWrites(context.auth, context.reqHeaders);

    const thread = await Comments.suggest({ ...input, auth: context.auth });

    trackComment(context.auth, thread, false);
    emitThreadUpdate(context.auth, thread);
    await askAssistant(context.auth, thread);

    return thread;
  }),
  updateSuggestion: authorizedHandlers.updateSuggestion.handler(async ({ context, input }) => {
    await limitVisitorWrites(context.auth, context.reqHeaders);

    const thread = await Comments.updateSuggestion({ ...input, auth: context.auth });

    return emitThreadUpdate(context.auth, thread);
  }),
  update: authorizedHandlers.update.handler(async ({ context, input }) => {
    await limitVisitorWrites(context.auth, context.reqHeaders);

    return emitThreadUpdate(context.auth, await Comments.update({ ...input, auth: context.auth }));
  }),
  delete: authorizedHandlers.delete.handler(async ({ context, input }) => {
    await limitVisitorWrites(context.auth, context.reqHeaders);

    const { deleted, thread, recipientID } = await Comments.delete({
      id: input.id,
      auth: context.auth
    });

    if (thread) emitThreadUpdate(context.auth, thread, recipientID);

    if (deleted) {
      emitCommentThreadEvent(context.auth.workspaceID, {
        action: "comment-thread:delete",
        memberID: getActorMemberID(context.auth),
        data: deleted
      });
    }
  }),
  share: authorizedHandlers.share.handler(async ({ context, input }) => {
    return emitThreadUpdate(context.auth, await Comments.share({ ...input, auth: context.auth }));
  }),
  applyProposal: authorizedHandlers.applyProposal.handler(async ({ context, input }) => {
    const { thread, state, recipientID } = await Assistant.proposals.apply({
      ...input,
      auth: context.auth,
      cookie: context.reqHeaders?.get("cookie") ?? "",
      fetch: getInProcessFetch()
    });

    if (state === "applied") {
      trackEvent("assistant_proposal_applied", context.auth, { thread_id: thread.id });
    }

    return emitThreadUpdate(context.auth, thread, recipientID);
  }),
  dismissProposal: authorizedHandlers.dismissProposal.handler(async ({ context, input }) => {
    const { thread, recipientID } = await Assistant.proposals.dismiss({
      ...input,
      auth: context.auth
    });

    trackEvent("assistant_proposal_dismissed", context.auth, { thread_id: thread.id });

    return emitThreadUpdate(context.auth, thread, recipientID);
  }),
  resolve: authorizedHandlers.resolve.handler(async ({ context, input }) => {
    const { thread, changed } = await Comments.resolve({ ...input, auth: context.auth });

    if (!changed) return thread;

    if (input.resolved) trackResolved(context.auth, thread, "resolved");

    return emitThreadUpdate(context.auth, thread);
  }),
  apply: authorizedHandlers.apply.handler(async ({ context, input }) => {
    const thread = await Comments.apply({ id: input.id, auth: context.auth });

    trackResolved(context.auth, thread, "suggestion_applied");

    return emitThreadUpdate(context.auth, thread);
  }),
  setApplied: authorizedHandlers.setApplied.handler(async ({ context, input }) => {
    const thread = await Comments.setApplied({ ...input, auth: context.auth });

    if (input.applied) trackResolved(context.auth, thread, "suggestion_applied");

    return emitThreadUpdate(context.auth, thread);
  })
});

export { commentsRouter };
