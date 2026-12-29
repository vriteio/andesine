import { comments, memberships, workspaces } from "@andesine/server/database";
import { generateUUID } from "@andesine/server/primitives";
import { toCommentID, toCommentThreadID, toEntryID } from "@andesine/contracts/primitives";
import { and, eq } from "drizzle-orm";
import { isAssistantConfigured } from "#backend/lib/assistant";
import { type CommentTarget, isCommentAuthor, resolveCommentTarget } from "#backend/lib/comments";
import { getViewerID, isGuestAuthorization, withAuthorization } from "#backend/lib/policy";
import { assistantRunQueue } from "#backend/lib/queue";
import { checkFollowUp } from "./check-follow-up";

interface StartRunInput {
  commentID: string;
}

type RunTrigger = "mention" | "follow_up";

/** Checks no access, as writing the comment did, and the run does again. */
const startRun = withAuthorization<StartRunInput, CommentTarget, RunTrigger | null>(
  {
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentTarget(database, workspaceID, input.commentID);
    }
  },
  async ({ auth, database, resolved, workspaceID }) => {
    // Agents and extensions can't start runs, which have the member's full access.
    const viewerID = getViewerID(auth);
    const isMember = viewerID && !isGuestAuthorization(auth);

    if (!isAssistantConfigured || !isMember || !isCommentAuthor(auth, resolved)) return null;

    const [comment] = await database
      .select({ mentionIDs: comments.mentionIDs, assistantID: memberships.id })
      .from(comments)
      .innerJoin(workspaces, eq(workspaces.id, comments.workspaceID))
      .innerJoin(memberships, eq(memberships.workspaceID, comments.workspaceID))
      .where(
        and(
          eq(comments.id, resolved.commentID),
          eq(comments.workspaceID, workspaceID),
          eq(workspaces.assistantEnabled, true),
          eq(memberships.kind, "assistant")
        )
      );

    if (!comment) return null;

    const { mentionIDs, assistantID } = comment;
    const { userID } = auth.session!;
    const isMentioned = mentionIDs.includes(assistantID);

    // Other mentions make the comment theirs.
    if (!isMentioned && mentionIDs.length) return null;

    const isAsked =
      isMentioned ||
      (await checkFollowUp(database, workspaceID, { target: resolved, assistantID, userID }));

    if (!isAsked) return null;

    const commentID = toCommentID(resolved.commentID);

    // The job ID keeps one comment from starting two runs.
    await assistantRunQueue.add(
      "run",
      {
        kind: "comment",
        runID: generateUUID(),
        commentID,
        workspaceID: auth.workspaceID,
        userID,
        entryID: toEntryID(resolved.entryID),
        threadID: toCommentThreadID(resolved.threadID)
      },
      { jobId: commentID }
    );

    return isMentioned ? "mention" : "follow_up";
  }
);

export { startRun };
