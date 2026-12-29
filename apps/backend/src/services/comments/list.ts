import { type CommentThread } from "@andesine/contracts/entities";
import { type Page } from "#backend/lib/api/pagination";
import { fetchCommentThreads, hideProposals, resolveCommentEntry } from "#backend/lib/comments";
import { getViewerID, withAuthorization } from "#backend/lib/policy";
import { DEFAULT_PAGE_SIZE } from "@andesine/contracts/limits";

interface ListCommentThreadsInput {
  entryID: string;
  resolved?: boolean;
  cursor?: string;
  limit?: number;
  /** Called for each thread the read auto-resolves or reopens. */
  onChange?(thread: CommentThread): void;
}

const listCommentThreads = withAuthorization<
  ListCommentThreadsInput,
  { collectionID: string | null },
  Page<CommentThread>
>(
  {
    actions: ({ input, resolved }) => ({
      entries: [
        { action: "entry:read", collectionID: resolved.collectionID, entryID: input.entryID }
      ]
    }),
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentEntry(database, workspaceID, input.entryID);
    }
  },
  async ({ auth, database, input, workspaceID }) => {
    const limit = input.limit ?? DEFAULT_PAGE_SIZE;
    const { threads, nextCursor } = await fetchCommentThreads(database, workspaceID, {
      ...input,
      viewerID: getViewerID(auth),
      limit
    });

    return {
      data: auth.visitor ? threads.map(hideProposals) : threads,
      pagination: { hasMore: nextCursor !== null, nextCursor }
    };
  }
);

export { listCommentThreads };
