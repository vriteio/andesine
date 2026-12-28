import { comments, type CommentProposalData } from "@andesine/server/database";
import { type CommentThread } from "@andesine/contracts/entities";
import { eq } from "drizzle-orm";
import { applyChanges, assertCanDecide, claimProposal } from "#backend/lib/assistant";
import {
  type CommentTarget,
  fetchCommentThread,
  resolveCommentTarget
} from "#backend/lib/comments";
import { getViewerID, withAuthorization } from "#backend/lib/policy";

interface ApplyProposalInput {
  id: string;
  cookie: string;
  fetch: typeof fetch;
}
interface ApplyProposalResult {
  thread: CommentThread;
  state: CommentProposalData["state"];
  recipientID?: string;
}

const applyProposal = withAuthorization<ApplyProposalInput, CommentTarget, ApplyProposalResult>(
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
  async ({ auth, authorization, database, input, resolved, workspaceID }) => {
    assertCanDecide(auth, authorization, resolved);

    const proposal = await claimProposal(database, comments, resolved.commentID, "applying");

    await applyChanges({
      auth,
      proposal,
      cookie: input.cookie,
      fetch: input.fetch,
      save: () => {
        return database
          .update(comments)
          .set({ proposal })
          .where(eq(comments.id, resolved.commentID));
      }
    });

    const recipientID = resolved.visibleToID ? getViewerID(auth) : undefined;

    return {
      recipientID,
      state: proposal.state,
      thread: await fetchCommentThread(database, workspaceID, resolved.threadID, recipientID)
    };
  }
);

export { applyProposal };
