import { comments, commentThreads } from "@andesine/server/database";
import { type CommentThread } from "@andesine/contracts/entities";
import { toCommentID, toCommentThreadID } from "@andesine/contracts/primitives";
import { generateUUID } from "@andesine/server/primitives";
import { eq } from "drizzle-orm";
import {
  type CommentThreadTarget,
  fetchCommentThread,
  getCommentAuthor,
  prepareCommentMentions,
  resolveCommentThreadTarget,
  writeCommentChange
} from "#backend/lib/comments";
import { notifyComment } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

interface ReplyToCommentThreadInput {
  threadID: string;
  content: string;
}

const replyToCommentThread = withAuthorization<
  ReplyToCommentThreadInput,
  CommentThreadTarget,
  CommentThread
>(
  {
    actions: ({ resolved }) => ({
      entries: [
        { action: "comment:create", collectionID: resolved.collectionID, entryID: resolved.entryID }
      ]
    }),
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentThreadTarget(database, workspaceID, input.threadID);
    }
  },
  async ({ auth, database, input, resolved, workspaceID }) => {
    const author = getCommentAuthor(auth);
    const commentID = generateUUID();
    const { content, mentionIDs } = await prepareCommentMentions(
      auth,
      workspaceID,
      resolved.entryID,
      input.content
    );

    await writeCommentChange(database, workspaceID, resolved, async (transaction) => {
      await transaction.insert(comments).values({
        id: commentID,
        workspaceID,
        threadID: resolved.threadID,
        ...author,
        content,
        mentionIDs
      });

      await transaction
        .update(commentThreads)
        .set({ updatedAt: new Date() })
        .where(eq(commentThreads.id, resolved.threadID));

      return {
        key: commentID,
        event: {
          type: "comment.created",
          data: {
            threadID: toCommentThreadID(resolved.threadID),
            commentID: toCommentID(commentID),
            reply: true
          }
        }
      };
    });

    void notifyComment({
      workspaceID,
      entryID: resolved.entryID,
      threadID: resolved.threadID,
      commentID,
      ...author,
      mentionIDs,
      reply: true
    });

    return fetchCommentThread(database, workspaceID, resolved.threadID);
  }
);

export { replyToCommentThread };
