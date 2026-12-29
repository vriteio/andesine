import { comments, commentThreads } from "@andesine/server/database";
import { type NotificationKind } from "@andesine/contracts/entities";
import { eq } from "drizzle-orm";
import { db } from "#backend/lib/adapters";
import { type CommentThreadTarget, getCommentAuthor } from "#backend/lib/comments";
import type { SessionData } from "#backend/lib/policy";
import { notify } from "./create";

/** All IDs are UUIDs. */
interface CommentNotificationInput {
  workspaceID: string;
  entryID: string;
  threadID: string;
  commentID: string;
  authorID: string | null;
  visitorID: string | null;
  mentionIDs: string[];
  visibleToID?: string | null;
  /** Notifies the thread's other participants. */
  reply?: boolean;
}

/** Mentions, then replies for the thread's participants who aren't mentioned. */
const notifyComment = async (input: CommentNotificationInput): Promise<void> => {
  const base = {
    workspaceID: input.workspaceID,
    entryID: input.entryID,
    threadID: input.threadID,
    commentID: input.commentID,
    actorID: input.authorID,
    visitorID: input.visitorID
  };

  if (input.visibleToID) {
    await notify({ ...base, kind: "reply", recipientIDs: [input.visibleToID] });

    return;
  }

  await notify({
    ...base,
    kind: "mention",
    recipientIDs: input.mentionIDs
  });

  if (!input.reply) return;

  try {
    const participants = await db
      .select({ threadAuthorID: commentThreads.authorID, authorID: comments.authorID })
      .from(commentThreads)
      .leftJoin(comments, eq(comments.threadID, commentThreads.id))
      .where(eq(commentThreads.id, input.threadID));
    const recipientIDs = participants
      .flatMap(({ threadAuthorID, authorID }) => [threadAuthorID, authorID])
      .filter((id) => !input.mentionIDs.includes(id ?? ""));

    await notify({ ...base, kind: "reply", recipientIDs });
  } catch (error) {
    console.error("Failed to notify a reply", { error });
  }
};

/** A status change of the thread by the signed-in member, for its author. */
const notifyThreadAuthor = (
  workspaceID: string,
  thread: CommentThreadTarget,
  kind: NotificationKind,
  auth: SessionData
): Promise<void> => {
  return notify({
    workspaceID,
    entryID: thread.entryID,
    threadID: thread.threadID,
    kind,
    recipientIDs: [thread.threadAuthorID],
    actorID: getCommentAuthor(auth).authorID
  });
};

export { notifyComment, notifyThreadAuthor };
