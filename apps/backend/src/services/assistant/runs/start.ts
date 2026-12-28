import { comments, memberships, workspaces } from "@andesine/server/database";
import { generateUUID } from "@andesine/server/primitives";
import { toCommentID, toCommentThreadID, toEntryID } from "@andesine/contracts/primitives";
import { and, eq, sql } from "drizzle-orm";
import { isAssistantConfigured } from "#backend/lib/assistant";
import { type CommentTarget, isCommentAuthor, resolveCommentTarget } from "#backend/lib/comments";
import { getViewerID, isGuestAuthorization, withAuthorization } from "#backend/lib/policy";
import { assistantRunQueue } from "#backend/lib/queue";

interface StartRunInput {
  commentID: string;
}

const startRun = withAuthorization<StartRunInput, CommentTarget, boolean>(
  {
    actions: ({ resolved }) => ({
      entries: [
        {
          action: "comment:create",
          collectionID: resolved.collectionID,
          entryID: resolved.entryID
        }
      ]
    }),
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentTarget(database, workspaceID, input.commentID);
    }
  },
  async ({ auth, database, resolved, workspaceID }) => {
    // Agents and extensions can't start runs, which have the member's full access.
    const viewerID = getViewerID(auth);
    const isMember = viewerID && !isGuestAuthorization(auth);

    if (!isAssistantConfigured || !isMember || !isCommentAuthor(auth, resolved)) return false;

    const [asked] = await database
      .select({ id: memberships.id })
      .from(comments)
      .innerJoin(workspaces, eq(workspaces.id, comments.workspaceID))
      .innerJoin(memberships, eq(memberships.workspaceID, comments.workspaceID))
      .where(
        and(
          eq(comments.id, resolved.commentID),
          eq(comments.workspaceID, workspaceID),
          eq(workspaces.assistantEnabled, true),
          eq(memberships.kind, "assistant"),
          sql`${memberships.id} = any(${comments.mentionIDs})`
        )
      );

    if (!asked) return false;

    const commentID = toCommentID(resolved.commentID);

    // The job ID keeps one comment from starting two runs.
    await assistantRunQueue.add(
      "run",
      {
        kind: "comment",
        runID: generateUUID(),
        commentID,
        workspaceID: auth.workspaceID,
        userID: auth.session!.userID,
        entryID: toEntryID(resolved.entryID),
        threadID: toCommentThreadID(resolved.threadID)
      },
      { jobId: commentID }
    );

    return true;
  }
);

export { startRun };
