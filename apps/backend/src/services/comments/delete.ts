import { comments, commentThreads } from "@andesine/server/database";
import { type CommentThread } from "@andesine/contracts/entities";
import { toCommentID, toCommentThreadID, toEntryID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, asc, eq, isNull, ne, or } from "drizzle-orm";
import {
  type CommentTarget,
  fetchCommentThread,
  isCommentAuthor,
  isVisibleTo,
  resolveCommentTarget,
  writeCommentChange
} from "#backend/lib/comments";
import { getViewerID, withAuthorization } from "#backend/lib/policy";

interface DeleteCommentResult {
  deleted?: { id: string; entryID: string };
  thread?: CommentThread;
  recipientID?: string;
}

const deleteComment = withAuthorization<{ id: string }, CommentTarget, DeleteCommentResult>(
  {
    actions: ({ resolved }) => ({
      entries: [
        { action: "entry:read", collectionID: resolved.collectionID, entryID: resolved.entryID }
      ]
    }),
    tree: true,
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentTarget(database, workspaceID, input.id);
    }
  },
  async ({ auth, authorization, database, resolved, workspaceID }) => {
    const isPrivate = resolved.visibleToID !== null;

    if (isPrivate && !isVisibleTo(auth, resolved)) {
      throw new ORPCError("NOT_FOUND", { message: "Comment not found" });
    }

    const canDeleteOwn =
      (isPrivate || isCommentAuthor(auth, resolved)) &&
      authorization.canEntry(resolved.collectionID, "comment:create");
    const canDeleteAny = authorization.canEntry(resolved.collectionID, "comment:resolve");

    if (!canDeleteOwn && !canDeleteAny) {
      throw new ORPCError("FORBIDDEN", { message: "Missing permission to delete the comment" });
    }

    // Stays first: later comments come after it, and deleting it deletes the thread.
    const [first] = await database
      .select({ id: comments.id })
      .from(comments)
      .where(and(eq(comments.workspaceID, workspaceID), eq(comments.threadID, resolved.threadID)))
      .orderBy(asc(comments.createdAt), asc(comments.id))
      .limit(1);
    const isFirst = first?.id === resolved.commentID;

    await writeCommentChange(database, workspaceID, resolved, async (transaction) => {
      // Others' replies need the resolve permission; checked under the lock that replies also take.
      if (isFirst && !canDeleteAny) {
        // The assistant's replies to the author don't count as others'.
        const isForOther = resolved.authorID
          ? or(isNull(comments.onBehalfOfID), ne(comments.onBehalfOfID, resolved.authorID))
          : undefined;
        const isOtherAuthor = resolved.visitorID
          ? or(isNull(comments.visitorID), ne(comments.visitorID, resolved.visitorID))
          : or(isNull(comments.authorID), ne(comments.authorID, resolved.authorID!));
        const [otherReply] = await transaction
          .select({ id: comments.id })
          .from(comments)
          .where(and(eq(comments.threadID, resolved.threadID), isOtherAuthor, isForOther))
          .limit(1);

        if (otherReply) {
          throw new ORPCError("FORBIDDEN", {
            message: "The thread has replies by others; deleting it needs permission to resolve"
          });
        }
      }

      await (isFirst
        ? transaction.delete(commentThreads).where(eq(commentThreads.id, resolved.threadID))
        : transaction.delete(comments).where(eq(comments.id, resolved.commentID)));

      if (isPrivate) return null;

      return {
        key: resolved.commentID,
        event: {
          type: "comment.deleted",
          data: {
            threadID: toCommentThreadID(resolved.threadID),
            commentID: toCommentID(resolved.commentID),
            threadDeleted: isFirst
          }
        }
      };
    });

    if (isFirst) {
      return {
        deleted: { id: toCommentThreadID(resolved.threadID), entryID: toEntryID(resolved.entryID) }
      };
    }

    const viewerID = isPrivate ? getViewerID(auth) : undefined;

    return {
      recipientID: viewerID,
      thread: await fetchCommentThread(database, workspaceID, resolved.threadID, viewerID)
    };
  }
);

export { deleteComment };
