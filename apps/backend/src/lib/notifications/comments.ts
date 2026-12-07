import { comments, commentThreads } from "@andesine/server/database";
import { eq } from "drizzle-orm";
import { db } from "#backend/lib/adapters";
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
  /** Mentions of the comment before an edit, which aren't notified again. */
  previousMentionIDs?: string[];
  /** Notifies the thread's other participants. */
  reply?: boolean;
}

/** Mentions, then replies for the thread's participants who aren't mentioned. */
const notifyComment = async (input: CommentNotificationInput): Promise<void> => {
  const previous = new Set(input.previousMentionIDs);
  const base = {
    workspaceID: input.workspaceID,
    entryID: input.entryID,
    threadID: input.threadID,
    commentID: input.commentID,
    actorID: input.authorID,
    visitorID: input.visitorID
  };

  await notify({
    ...base,
    kind: "mention",
    recipientIDs: input.mentionIDs.filter((id) => !previous.has(id))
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

export { notifyComment };
