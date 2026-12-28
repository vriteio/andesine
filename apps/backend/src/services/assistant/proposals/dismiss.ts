import { comments } from "@andesine/server/database";
import { type CommentThread } from "@andesine/contracts/entities";
import { assertCanDecide, claimProposal } from "#backend/lib/assistant";
import {
  type CommentTarget,
  fetchCommentThread,
  resolveCommentTarget
} from "#backend/lib/comments";
import { getViewerID, withAuthorization } from "#backend/lib/policy";

interface DismissProposalResult {
  thread: CommentThread;
  recipientID?: string;
}

const dismissProposal = withAuthorization<{ id: string }, CommentTarget, DismissProposalResult>(
  {
    actions: ({ resolved }) => ({
      entries: [
        { action: "comment:create", collectionID: resolved.collectionID, entryID: resolved.entryID }
      ]
    }),
    tree: true,
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentTarget(database, workspaceID, input.id);
    }
  },
  async ({ auth, authorization, database, resolved, workspaceID }) => {
    assertCanDecide(auth, authorization, resolved);
    await claimProposal(database, comments, resolved.commentID, "dismissed");

    const recipientID = resolved.visibleToID ? getViewerID(auth) : undefined;

    return {
      recipientID,
      thread: await fetchCommentThread(database, workspaceID, resolved.threadID, recipientID)
    };
  }
);

export { dismissProposal };
