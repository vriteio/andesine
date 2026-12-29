import { contentNodeType } from "@andesine/document";
import { id } from "../primitives/id";
import { visitorType } from "./shares";
import * as z from "zod";

const commentAnchorType = z.object({
  start: z.base64().max(1024).describe("Encoded Y.js relative position of the anchor start"),
  end: z.base64().max(1024).describe("Encoded Y.js relative position of the anchor end")
});
const commentAnchorStatusType = z
  .enum(["active", "outdated", "orphaned"])
  .describe(
    "active: the anchor matches, or the suggestion applies on top of edits made since; outdated: the anchored text changed, or the suggestion conflicts with edits of the same words; orphaned: the text or blocks are gone. Open suggestions that no longer apply are resolved, and reopen when they apply again"
  );
const commentContentType = z.string().trim().min(1).max(10000);
const commentSuggestionType = z.object({
  blockIDs: z
    .array(z.string())
    .describe("Consecutive blocks that the suggestion replaces; empty for an insertion"),
  after: z
    .string()
    .nullable()
    .describe("Block after which an insertion goes, or null for the start of the entry"),
  base: z.array(contentNodeType).describe("The replaced blocks when the suggestion was saved"),
  blocks: z.array(contentNodeType).describe("Suggested blocks, empty for a deletion"),
  title: z
    .object({
      base: z.string().describe("The entry title when the suggestion was saved"),
      suggested: z.string().describe("Suggested entry title")
    })
    .optional()
    .describe("Suggested entry title; its blocks are empty")
});
const commentProposalFieldType = z.object({
  name: z.string().describe("Name of the field"),
  type: z.string().describe("Type of the property, or fragment"),
  optional: z.boolean().optional().describe("Whether entries can leave out the field"),
  state: z.enum(["added", "changed", "removed", "kept"]).describe("What happens to the field"),
  note: z.string().nullable().describe("What changes in the field, one change per line, or null")
});
const commentProposalType = z.object({
  state: z
    .enum(["open", "applying", "applied", "failed", "dismissed"])
    .describe("open: waits for a person; failed: stopped at the first change that isn't done"),
  error: z.string().nullable().describe("Why a failed proposal stopped, or null"),
  changes: z
    .array(
      z.object({
        tool: z.string().describe("MCP tool that makes the change"),
        title: z.string().describe("The change in words"),
        detail: z.string().nullable().describe("Content or effects of the change"),
        item: z
          .object({ id: id(), path: z.string().describe("Path of the item, as in the title") })
          .optional()
          .describe("Existing entry or collection that changes"),
        destination: z
          .object({
            id: id(),
            path: z.string().describe("Path of the collection, as in the title")
          })
          .optional()
          .describe("Collection that the item moves to"),
        fields: z
          .array(commentProposalFieldType)
          .optional()
          .describe("Fields of a new schema, compared with the current ones"),
        done: z.boolean().describe("Whether the change is applied")
      })
    )
    .describe("Changes in the order they apply")
});
const commentType = z.object({
  id: id().describe("ID of the comment"),
  threadID: id().describe("ID of the comment thread"),
  authorID: id().nullable().describe("Membership that wrote the comment, or null when removed"),
  visitor: visitorType.nullable().describe("Visitor that wrote the comment, or null for members"),
  onBehalfOfID: id()
    .nullable()
    .describe("Member that asked the assistant, Ande, for the comment, or null for other comments"),
  private: z.boolean().describe("Whether only you can see the comment"),
  content: z.string().describe("Text of the comment"),
  proposal: commentProposalType
    .nullable()
    .describe("Changes that the assistant proposes and a member can apply, or null for none"),
  mentionIDs: z
    .array(id())
    .describe("Memberships mentioned in the comment, from its @[ms_...] mentions"),
  createdAt: z.iso.datetime().describe("Time when the comment was created"),
  updatedAt: z.iso.datetime().describe("Time when the comment was last updated")
});
const commentThreadType = z.object({
  id: id().describe("ID of the comment thread"),
  entryID: id().describe("ID of the commented entry"),
  blockID: z.string().nullable().describe("ID of the commented block, or null for the entry"),
  anchor: commentAnchorType.nullable().describe("Text range of the thread, or null for a block"),
  quote: z.string().nullable().describe("Commented text when the thread was created"),
  status: commentAnchorStatusType,
  text: z.string().nullable().describe("Current text of the range, or null for none"),
  suggestion: commentSuggestionType.nullable().describe("Suggested change, or null for none"),
  appliedAt: z.iso.datetime().nullable().describe("Time when the suggestion was applied"),
  authorID: id().nullable().describe("Membership that created the thread, or null when removed"),
  visitor: visitorType.nullable().describe("Visitor that created the thread, or null for members"),
  resolvedAt: z.iso.datetime().nullable().describe("Time when the thread was resolved"),
  resolvedByID: id().nullable().describe("Membership that resolved the thread"),
  autoResolved: z
    .boolean()
    .describe(
      "Whether the thread was resolved as its suggestion can't apply; it reopens once it can"
    ),
  createdAt: z.iso.datetime().describe("Time when the thread was created"),
  comments: z.array(commentType).describe("Comments of the thread, oldest first")
});
type CommentAnchor = z.infer<typeof commentAnchorType>;
type CommentAnchorStatus = z.infer<typeof commentAnchorStatusType>;
type Comment = z.infer<typeof commentType>;
type CommentProposal = z.infer<typeof commentProposalType>;
type CommentSuggestion = z.infer<typeof commentSuggestionType>;
type CommentThread = z.infer<typeof commentThreadType>;
export {
  commentAnchorStatusType,
  commentAnchorType,
  commentContentType,
  commentProposalType,
  commentSuggestionType,
  commentThreadType,
  commentType
};
export type {
  Comment,
  CommentAnchor,
  CommentAnchorStatus,
  CommentProposal,
  CommentSuggestion,
  CommentThread
};
