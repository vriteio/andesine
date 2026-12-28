import { comments, commentThreads } from "@andesine/server/database";
import { type CommentThread } from "@andesine/contracts/entities";
import { toCommentID, toCommentThreadID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import {
  type CommentTarget,
  fetchCommentThread,
  isVisibleTo,
  resolveCommentTarget,
  writeCommentChange
} from "#backend/lib/comments";
import { withAuthorization } from "#backend/lib/policy";

const shareComment = withAuthorization<{ id: string }, CommentTarget, CommentThread>(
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
  async ({ auth, database, resolved, workspaceID }) => {
    if (!isVisibleTo(auth, resolved)) {
      throw new ORPCError("NOT_FOUND", { message: "Comment not found" });
    }

    await writeCommentChange(database, workspaceID, resolved, async (transaction) => {
      await transaction
        .update(comments)
        .set({ visibleToID: null })
        .where(eq(comments.id, resolved.commentID));
      await transaction
        .update(commentThreads)
        .set({ updatedAt: new Date() })
        .where(eq(commentThreads.id, resolved.threadID));

      return {
        key: resolved.commentID,
        event: {
          type: "comment.created",
          data: {
            threadID: toCommentThreadID(resolved.threadID),
            commentID: toCommentID(resolved.commentID),
            reply: true
          }
        }
      };
    });

    return fetchCommentThread(database, workspaceID, resolved.threadID);
  }
);

export { shareComment };
