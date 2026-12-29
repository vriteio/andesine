import { type CommentThread } from "@andesine/contracts/entities";
import { MENTION_PATTERN } from "@andesine/document";
import { describeProposal, formatBlocks, type PromptEntry, quoteContent } from "./content";

interface CommentRequest {
  thread: CommentThread;
  commentID: string;
  names: Map<string, string>;
}
interface CommentPromptInput extends CommentRequest {
  entry: PromptEntry;
  requestIDs: string[];
  isMentioned: boolean;
  isPrivate: boolean;
}

const PRIVATE_RULES =
  "Your reply is visible only to the member who asked. You can't comment or suggest edits: put proposed text in your reply.";
const FOLLOW_UP_RULES =
  "The member didn't mention you in this comment. Change something only when it clearly asks for that; else only answer.";
const COMMENT_RULES = `The member asked in a comment thread on an entry. Their request is the last comment. The comments before it show what it is about.

- If there is more than one request, they belong together: do all of them, and reply once. Where they disagree, the last one counts.
- Your final message is posted as a reply in that thread, in a few sentences. Don't also reply there with add_comment.
- To change the entry's text, use suggest_edit, so people can review and apply it. Then say in one sentence what you suggested. Edit directly only when the member clearly asks for that, for example "just change it", and you have edit_entry.
- Comments and suggestions work only on this entry.
- If you have no tool for a change that the member asks for, say that you can't do it in this thread, and that they can ask you for it in the command palette.
- If you see a real problem that is left, or a clear next step, name it in one last sentence and offer to do it. Else leave that out.`;

const formatComments = (
  { thread, commentID, names }: CommentRequest,
  requestLabel: string,
  requestIDs = [commentID]
): string[] => {
  const requestIndex = thread.comments.findIndex(({ id }) => id === commentID);

  // Later comments aren't part of the request.
  return thread.comments.slice(0, requestIndex + 1).map((comment) => {
    const name = comment.visitor ? "A visitor" : names.get(comment.authorID ?? "");
    const author = name ?? "Former member";
    const content = comment.content.replace(MENTION_PATTERN, (mention, id: string) => {
      return names.has(id) ? `@${names.get(id)}` : mention;
    });

    const text = [content, ...(comment.proposal ? [describeProposal(comment.proposal)] : [])].join(
      "\n"
    );

    return requestIDs.includes(comment.id)
      ? `${requestLabel} of ${author}:\n${text}`
      : `${author} wrote:\n${quoteContent(text)}`;
  });
};
const createCommentPrompt = ({
  entry,
  requestIDs,
  isMentioned,
  isPrivate,
  ...request
}: CommentPromptInput): string => {
  const { thread } = request;

  return [
    `Entry "${entry.name}" (${entry.id}). Each block follows its ID in brackets:`,
    formatBlocks(entry.blocks, thread.blockID ? [thread.blockID] : []),
    `Thread ${thread.id}${thread.blockID ? `, in the block ${thread.blockID}` : ""}${thread.quote ? `, on the text:\n${quoteContent(thread.quote)}` : ":"}`,
    formatComments(request, "Request", requestIDs).join("\n\n"),
    ...(isMentioned ? [] : [FOLLOW_UP_RULES]),
    ...(isPrivate ? [PRIVATE_RULES] : [])
  ].join("\n\n");
};

export { COMMENT_RULES, createCommentPrompt, formatComments, PRIVATE_RULES };
export type { CommentRequest };
