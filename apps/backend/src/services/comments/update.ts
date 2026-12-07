import { comments, commentThreads } from "@andesine/server/database";
import { type CommentThread } from "@andesine/contracts/entities";
import { toCommentID, toCommentThreadID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import {
  type CommentTarget,
  fetchCommentThread,
  isCommentAuthor,
  prepareCommentMentions,
  resolveCommentTarget,
  writeCommentChange
} from "#backend/lib/comments";
import { notifyComment } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

interface UpdateCommentInput {
  id: string;
  content: string;
}

const updateComment = withAuthorization<UpdateCommentInput, CommentTarget, CommentThread>(
  {
    actions: ({ resolved }) => ({
      entries: [
        { action: "comment:create", collectionID: resolved.collectionID, entryID: resolved.entryID }
      ]
    }),
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentTarget(database, workspaceID, input.id);
    }
  },
  async ({ auth, database, input, resolved, workspaceID }) => {
    if (!isCommentAuthor(auth, resolved)) {
      throw new ORPCError("FORBIDDEN", { message: "Only the author can edit" });
    }

    const { content, mentionIDs } = await prepareCommentMentions(
      auth,
      workspaceID,
      resolved.entryID,
      input.content
    );

    let previousMentionIDs: string[] = [];

    await writeCommentChange(database, workspaceID, resolved, async (transaction) => {
      const [previous] = await transaction
        .select({ mentionIDs: comments.mentionIDs })
        .from(comments)
        .where(eq(comments.id, resolved.commentID))
        .for("update");

      previousMentionIDs = previous?.mentionIDs ?? [];

      await transaction
        .update(comments)
        .set({ content, mentionIDs, updatedAt: new Date() })
        .where(eq(comments.id, resolved.commentID));
      // Bumps the thread, so a pending join sees the change.
      await transaction
        .update(commentThreads)
        .set({ updatedAt: new Date() })
        .where(eq(commentThreads.id, resolved.threadID));

      return {
        key: resolved.commentID,
        event: {
          type: "comment.updated",
          data: {
            threadID: toCommentThreadID(resolved.threadID),
            commentID: toCommentID(resolved.commentID)
          }
        }
      };
    });

    void notifyComment({
      workspaceID,
      entryID: resolved.entryID,
      threadID: resolved.threadID,
      commentID: resolved.commentID,
      authorID: resolved.authorID,
      visitorID: resolved.visitorID,
      mentionIDs,
      previousMentionIDs
    });

    return fetchCommentThread(database, workspaceID, resolved.threadID);
  }
);

export { updateComment };
