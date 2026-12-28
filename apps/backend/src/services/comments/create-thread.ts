import { comments, commentThreads } from "@andesine/server/database";
import { generateUUID } from "@andesine/server/primitives";
import { type CommentThread } from "@andesine/contracts/entities";
import { toCommentID, toCommentThreadID, toEntryID, toUUID } from "@andesine/contracts/primitives";
import {
  createAnchor,
  createTextSuggestion,
  fetchCommentThread,
  getCommentAuthor,
  getInvokerID,
  prepareCommentMentions,
  readEntryDocument,
  resolveCommentEntry,
  writeCommentChange
} from "#backend/lib/comments";
import { notifyComment } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

interface CreateCommentThreadInput {
  entryID: string;
  blockID?: string;
  quote?: string;
  offset?: number;
  content: string;
  suggestion?: string;
}

const createCommentThread = withAuthorization<
  CreateCommentThreadInput,
  { collectionID: string | null },
  CommentThread
>(
  {
    actions: ({ input, resolved }) => ({
      entries: [
        { action: "comment:create", collectionID: resolved.collectionID, entryID: input.entryID }
      ]
    }),
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentEntry(database, workspaceID, input.entryID);
    }
  },
  async ({ auth, database, input, resolved, workspaceID }) => {
    const author = getCommentAuthor(auth);
    const entryID = toUUID(input.entryID);
    const { content, mentionIDs } = await prepareCommentMentions(auth, workspaceID, input.content);
    const threadID = generateUUID();
    const commentID = generateUUID();
    const { anchor, blockID, suggestion } = await readEntryDocument(
      database,
      workspaceID,
      // The document name must be the canonical entry ID, whatever form the input has.
      toEntryID(entryID),
      (document) => {
        const created = createAnchor(document, {
          blockID: input.blockID ?? null,
          quote: input.quote,
          offset: input.offset,
          singleText: input.suggestion !== undefined
        });
        const { anchor } = created;
        const suggestion =
          anchor && input.quote !== undefined && input.suggestion !== undefined
            ? createTextSuggestion(document, anchor, input.quote, input.suggestion)
            : null;

        return { ...created, suggestion };
      }
    );

    await writeCommentChange(
      database,
      workspaceID,
      { entryID, collectionID: resolved.collectionID },
      async (transaction) => {
        await transaction.insert(commentThreads).values({
          id: threadID,
          workspaceID,
          entryID,
          blockID,
          anchorStart: anchor?.start ?? null,
          anchorEnd: anchor?.end ?? null,
          quote: input.quote ?? null,
          suggestion,
          ...author
        });

        await transaction.insert(comments).values({
          id: commentID,
          workspaceID,
          threadID,
          ...author,
          onBehalfOfID: getInvokerID(auth),
          content,
          mentionIDs
        });

        return {
          key: commentID,
          event: {
            type: "comment.created",
            data: {
              threadID: toCommentThreadID(threadID),
              commentID: toCommentID(commentID),
              reply: false
            }
          }
        };
      }
    );

    void notifyComment({ workspaceID, entryID, threadID, commentID, ...author, mentionIDs });

    return fetchCommentThread(database, workspaceID, threadID);
  }
);

export { createCommentThread };
