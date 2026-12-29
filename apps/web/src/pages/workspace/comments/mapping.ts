import type {
  EditorCommentThread,
  EditorOwnSuggestion,
  EditorSuggestionPatch
} from "@andesine/editor";
import { type CommentThread } from "#web/lib/data/comments";

interface ThreadMapping {
  getMemberName(memberID: string | null): string;
  getMemberImage?(memberID: string | null): string | undefined;
  isOwn(author: CommentAuthor): boolean;
  canResolve: boolean;
  /** Only while the user can ask it. */
  assistantID?: string;
}

type ThreadComment = CommentThread["comments"][number];
type CommentAuthor = Pick<CommentThread, "authorID" | "visitor">;

/** A title patch has no blocks, as the API takes one source. */
const toSuggestionInput = ({ blockIDs, after, blocks, title }: EditorSuggestionPatch) => {
  return title === undefined ? { blockIDs, after, blocks } : { blockIDs, after, title };
};
/** Shared threads come without private comments, so the known ones stay. */
const keepPrivateComments = (thread: CommentThread, current: CommentThread): CommentThread => {
  const kept = current.comments.filter((comment) => {
    return comment.private && !thread.comments.some(({ id }) => id === comment.id);
  });

  if (!kept.length) return thread;

  const comments = [...thread.comments, ...kept].sort((a, b) => {
    return a.createdAt.localeCompare(b.createdAt);
  });

  return { ...thread, comments };
};
const getAuthorName = (comment: ThreadComment, mapping: ThreadMapping): string => {
  if (comment.visitor) return `${comment.visitor.name ?? "Anonymous"} (visitor)`;

  const name = mapping.getMemberName(comment.authorID);

  return comment.onBehalfOfID ? `${name} for ${mapping.getMemberName(comment.onBehalfOfID)}` : name;
};
const mapThread = (thread: CommentThread, mapping: ThreadMapping): EditorCommentThread => ({
  id: thread.id,
  anchor: thread.anchor,
  blockID: thread.blockID,
  resolved: thread.resolvedAt !== null,
  autoResolved: thread.autoResolved,
  quote: thread.quote,
  status: thread.status,
  suggestion: thread.suggestion && { ...thread.suggestion, applied: thread.appliedAt !== null },
  comments: thread.comments.map((comment) => ({
    id: comment.id,
    authorName: getAuthorName(comment, mapping),
    authorImage: comment.visitor ? undefined : mapping.getMemberImage?.(comment.authorID),
    content: comment.content,
    createdAt: comment.createdAt,
    editable: mapping.isOwn(comment),
    deletable: mapping.isOwn(comment) || mapping.canResolve || comment.private,
    private: comment.private,
    proposal: comment.proposal
  })),
  followed: thread.comments.some(({ authorID }) => authorID === mapping.assistantID)
});
/** The user's open suggestions, oldest first, for suggesting mode. */
const getOwnSuggestions = (
  threads: CommentThread[],
  isOwn: (author: CommentAuthor) => boolean
): EditorOwnSuggestion[] => {
  const sorted = [...threads].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return sorted.flatMap((thread) => {
    const { suggestion, comments } = thread;
    const isOwnOpen = suggestion && !thread.resolvedAt && !thread.appliedAt && isOwn(thread);

    if (!isOwnOpen) return [];

    return [
      {
        ...suggestion,
        title: suggestion.title?.suggested,
        titleBase: suggestion.title?.base,
        threadID: thread.id,
        status: thread.status,
        discussed: comments.length > 1 || Boolean(comments[0]?.content.trim())
      }
    ];
  });
};

export { getOwnSuggestions, keepPrivateComments, mapThread, toSuggestionInput };
