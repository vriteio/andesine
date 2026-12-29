import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CODE_SPAN_PATTERN } from "@andesine/document";
import * as z from "zod";
import {
  entryURL,
  MDX_HINT,
  resolveEntryID,
  runTool,
  type AndesineClient,
  type ToolContext
} from "../context";

type CommentThread = Awaited<ReturnType<ToolContext["client"]["comments"]["list"]>>["data"][number];
type Member = Awaited<ReturnType<ToolContext["client"]["memberships"]["list"]>>["data"][number];

const contentSchema = z
  .string()
  .min(1)
  .describe(
    "Text of the comment, in Markdown: **bold**, _italic_, ~~strike~~, `code`, [links](url), @[email] mentions"
  );
const EMAIL_MENTION_PATTERN = /@\[([^\]\s@]+@[^\]\s]+)\]/g;
const entrySchema = z.string().describe("Entry ID (ent_...) or path (/Collection/Entry)");
const readAnnotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const writeAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false
};

const mapThread = (thread: CommentThread) => ({
  id: thread.id,
  status: thread.status,
  resolved: thread.resolvedAt !== null,
  blockID: thread.blockID ?? undefined,
  quote: thread.quote ?? undefined,
  currentText: thread.text !== thread.quote ? (thread.text ?? undefined) : undefined,
  suggestion: thread.suggestion ?? undefined,
  applied: thread.appliedAt !== null || undefined,
  comments: thread.comments.map((comment) => ({
    id: comment.id,
    authorID: comment.authorID,
    onBehalfOf: comment.onBehalfOfID ?? undefined,
    visitor: comment.visitor ? (comment.visitor.name ?? "Anonymous") : undefined,
    content: comment.content,
    mentions: comment.mentionIDs.length ? comment.mentionIDs : undefined
  }))
});
/** Guests' own lists have no kinds or roles, so their role stays unset. */
const toRoleLabel = (member: Member): string | undefined => {
  if (!member.kind) return undefined;
  if (member.kind === "guest") return "Guest";

  return member.admin ? "Administrator" : member.roleName;
};

/** Turns @[email] mentions outside code into @[ms_...]; fails on unknown emails. */
const resolveMentions = async (context: ToolContext, content: string): Promise<string> => {
  // Odd parts are code spans.
  const parts = content.split(CODE_SPAN_PATTERN);
  const text = parts.filter((_, index) => index % 2 === 0).join(" ");
  const pending = new Set(
    [...text.matchAll(EMAIL_MENTION_PATTERN)].map(([, email]) => email.toLowerCase())
  );
  const idsByEmail = new Map<string, string>();

  let cursor: string | undefined;

  while (pending.size) {
    const { data, pagination } = await context.client.memberships.list({ cursor, limit: 100 });

    for (const member of data) {
      const email = member.profile.email?.toLowerCase();

      if (email && pending.delete(email)) idsByEmail.set(email, member.id);
    }

    cursor = pagination.nextCursor ?? undefined;

    if (!cursor) break;
  }

  if (pending.size) {
    throw new Error(`No workspace members with these emails: ${[...pending].join(", ")}`);
  }

  return parts
    .map((part, index) => {
      if (index % 2) return part;

      return part.replace(EMAIL_MENTION_PATTERN, (_, email: string) => {
        return `@[${idsByEmail.get(email.toLowerCase())}]`;
      });
    })
    .join("");
};
const findComment = async (client: AndesineClient, entryID: string, commentID: string) => {
  let cursor: string | undefined;

  do {
    const { data, pagination } = await client.comments.list({ entryID, cursor, limit: 100 });

    for (const thread of data) {
      const comment = thread.comments.find(({ id }) => id === commentID);

      if (comment) return { comment, deletesThread: thread.comments[0].id === commentID };
    }

    cursor = pagination.nextCursor ?? undefined;
  } while (cursor);

  throw new Error(`The entry has no comment ${commentID}`);
};
const registerListComments = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "list_comments",
    {
      title: "List comments",
      description:
        "Lists the comment threads of an entry; list_members has the names of authors and mentions. Comments by people an entry is shared with have visitor (their name) instead of authorID; those by Ande, the workspace's assistant, have onBehalfOf, the member who asked. status: active (the quote matches; a suggestion applies, moved onto edits made since), outdated (the quoted text changed, and currentText has it; or a suggestion conflicts with edits of the same words), or orphaned (the text or blocks are gone). Open suggestions that no longer apply are resolved. suggestion has the blocks it replaces (base) and the suggested blocks, as ProseMirror JSON, on top of the current content.",
      inputSchema: {
        entry: entrySchema,
        resolved: z
          .boolean()
          .optional()
          .describe("Only resolved or only open threads (default: all)"),
        cursor: z.string().optional().describe("nextCursor from the previous page")
      },
      annotations: { ...readAnnotations, title: "List comments" }
    },
    runTool(async ({ entry, resolved, cursor }) => {
      const entryID = await resolveEntryID(context, entry);
      const { data, pagination } = await context.client.comments.list({
        entryID,
        resolved,
        cursor,
        limit: 100
      });

      return {
        threads: data.map(mapThread),
        nextCursor: pagination.nextCursor ?? undefined,
        url: entryURL(context, entryID)
      };
    })
  );
};
const registerAddComment = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "add_comment",
    {
      title: "Add a comment",
      description: `Starts a comment thread, or replies to one with thread. quote comments on text: plain text as readers see it (no MDX markup; \\n between blocks) that occurs once in the entry; add blockID (from fetch with format blocks) when it occurs more than once. blockID alone comments on a block, and neither comments on the entry. suggestion proposes a replacement for a quote within one paragraph that people can apply; for other changes, use suggest_edit. @[email] or @[ms_...] in content mentions a member or guest who can read the entry and notifies them; list_members has the emails and IDs.${context.notesHint}`,
      inputSchema: {
        entry: entrySchema.optional().describe("Entry for a new thread"),
        thread: z.string().optional().describe("Thread ID (cth_...) to reply to"),
        content: contentSchema,
        quote: z.string().min(1).optional().describe("Text to comment on, for a new thread"),
        blockID: z.string().optional().describe("Block to comment on, for a new thread"),
        suggestion: z
          .string()
          .optional()
          .describe("Replacement for the quoted text, for a new thread")
      },
      annotations: { ...writeAnnotations, title: "Add a comment" }
    },
    runTool(async ({ entry, thread, content, quote, blockID, suggestion }) => {
      const body = { content: await resolveMentions(context, content) };

      if (thread) {
        if (entry || quote || blockID || suggestion !== undefined) {
          throw new Error("A reply takes thread, without entry, quote, blockID or suggestion");
        }

        return mapThread(await context.client.comments.reply({ ...body, threadID: thread }));
      }

      if (!entry) throw new Error("Set entry for a new thread, or thread for a reply");

      const entryID = await resolveEntryID(context, entry);

      return mapThread(
        await context.client.comments.createThread({ ...body, entryID, quote, blockID, suggestion })
      );
    })
  );
};
const registerSuggestEdit = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "suggest_edit",
    {
      title: "Suggest an edit",
      description: `Suggests replacing consecutive blocks (blockIDs from fetch with format blocks) with MDX, inserting MDX after a block, or a new entry title (title, with empty blockIDs), for people to review and apply. Empty mdx suggests deleting the blocks. Use it instead of edit_entry to propose changes for review. It joins your own overlapping suggestion when that has no replies or note, and returns that thread.${MDX_HINT}${context.notesHint}`,
      inputSchema: {
        entry: entrySchema,
        blockIDs: z.array(z.string()).describe("Consecutive blocks to replace; empty to insert"),
        after: z
          .string()
          .optional()
          .describe("For an insertion: block after which the MDX goes (default: the start)"),
        mdx: z.string().optional().describe("Suggested blocks in MDX; set it or title"),
        title: z.string().optional().describe("Suggested entry title, instead of mdx"),
        content: z
          .string()
          .optional()
          .describe("Comment explaining the suggestion, in Markdown; @[email] mentions a member")
      },
      annotations: { ...writeAnnotations, title: "Suggest an edit" }
    },
    runTool(async ({ entry, blockIDs, after, mdx, title, content }) => {
      if ((mdx === undefined) === (title === undefined)) throw new Error("Set mdx or title");

      const entryID = await resolveEntryID(context, entry);

      return mapThread(
        await context.client.comments.suggest({
          entryID,
          blockIDs,
          after: after ?? null,
          mdx,
          title,
          content: content && (await resolveMentions(context, content))
        })
      );
    })
  );
};
const registerUpdateComment = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "update_comment",
    {
      title: "Edit a comment",
      description: "Replaces the text of your own comment. Its suggestion stays the same.",
      inputSchema: {
        comment: z.string().describe("Comment ID (cmt_...) from list_comments"),
        content: contentSchema
      },
      annotations: { ...writeAnnotations, idempotentHint: true, title: "Edit a comment" }
    },
    runTool(async ({ comment, content }) => {
      const body = { content: await resolveMentions(context, content) };

      return mapThread(await context.client.comments.update({ ...body, id: comment }));
    })
  );
};
const registerDeleteComment = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "delete_comment",
    {
      title: "Delete a comment",
      description:
        "Deletes a comment for good; the first comment of a thread deletes the whole thread. To close a thread, use resolve_comment instead.",
      inputSchema: {
        entry: entrySchema,
        comment: z.string().describe("Comment ID (cmt_...) from list_comments")
      },
      annotations: { ...writeAnnotations, destructiveHint: true, title: "Delete a comment" }
    },
    runTool(async ({ entry, comment }) => {
      const entryID = await resolveEntryID(context, entry);
      const { deletesThread } = await findComment(context.client, entryID, comment);

      await context.client.comments.delete({ id: comment });

      return { deleted: comment, threadDeleted: deletesThread };
    })
  );
};
const registerResolveComment = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "resolve_comment",
    {
      title: "Resolve a comment thread",
      description:
        "Resolves a comment thread, or reopens it with resolved false. A suggestion that no longer applies can't be reopened; suggest the change again instead.",
      inputSchema: {
        thread: z.string().describe("Thread ID (cth_...)"),
        resolved: z.boolean().default(true)
      },
      annotations: { ...writeAnnotations, idempotentHint: true, title: "Resolve a comment thread" }
    },
    runTool(async ({ thread, resolved }) => {
      return mapThread(await context.client.comments.resolve({ id: thread, resolved }));
    })
  );
};
const registerApplySuggestion = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "apply_suggestion",
    {
      title: "Apply a suggestion",
      description:
        "Writes a thread's suggestion into the entry and resolves the thread. Edits made since the suggestion was saved are kept; fails when they change the same words.",
      inputSchema: { thread: z.string().describe("Thread ID (cth_...) with the suggestion") },
      annotations: { ...writeAnnotations, title: "Apply a suggestion" }
    },
    runTool(async ({ thread }) => {
      return mapThread(await context.client.comments.apply({ id: thread }));
    })
  );
};

const registerListNotifications = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "list_notifications",
    {
      title: "List notifications",
      description:
        "Lists your notifications, newest first: mentions, replies in your comment threads, your resolved threads and suggestions, and people properties you were added to. Use it to find what needs your attention; it marks nothing as read; mark_notifications_read does. Pass cursor from the previous page to continue.",
      inputSchema: {
        unread: z.boolean().default(true).describe("Only unread notifications"),
        cursor: z.string().optional().describe("nextCursor from the previous page"),
        limit: z.number().int().min(1).max(100).default(20)
      },
      annotations: { ...readAnnotations, title: "List notifications" }
    },
    runTool(async ({ unread, cursor, limit }) => {
      const { data, pagination, unreadCount } = await context.client.notifications.list({
        // The API's false means read only.
        unread: unread || undefined,
        cursor,
        limit
      });

      return {
        unreadCount,
        notifications: data.map((notification) => ({
          id: notification.id,
          kind: notification.kind,
          entry: notification.entryID,
          entryName: notification.entryName,
          entryURL: entryURL(context, notification.entryID),
          thread: notification.threadID ?? undefined,
          property: notification.property ?? undefined,
          actorID: notification.actorID ?? undefined,
          visitor: notification.visitor ? (notification.visitor.name ?? "Anonymous") : undefined,
          excerpt: notification.excerpt ?? undefined,
          read: notification.readAt !== null,
          createdAt: notification.createdAt
        })),
        nextCursor: pagination.nextCursor ?? undefined
      };
    })
  );
};
const registerMarkNotificationsRead = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "mark_notifications_read",
    {
      title: "Mark notifications as read",
      description:
        "Marks your notifications as read: those in ids, those of a comment thread, or all of them. Set exactly one. Do it only when the person asks, or after you handled what they are about.",
      inputSchema: {
        ids: z.array(z.string()).min(1).max(100).optional().describe("IDs from list_notifications"),
        thread: z.string().optional().describe("Thread ID (cth_...)"),
        all: z.literal(true).optional()
      },
      annotations: {
        ...writeAnnotations,
        idempotentHint: true,
        title: "Mark notifications as read"
      }
    },
    runTool(async ({ ids, thread, all }) => {
      if ([ids, thread, all].filter(Boolean).length !== 1) {
        throw new Error("Set exactly one of ids, thread, and all");
      }

      await context.client.notifications.markRead({ ids, threadID: thread });

      return { read: true };
    })
  );
};
const registerListMembers = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "list_members",
    {
      title: "List workspace members",
      description:
        "Lists workspace members and guests with their membership IDs (ms_...), names, emails and roles: emails or IDs for mentions, IDs for comment authors and notification actors. Guests have the role Guest; for guests, the list has no emails or roles. Pass cursor from the previous page to continue.",
      inputSchema: {
        cursor: z.string().optional().describe("nextCursor from the previous page"),
        limit: z.number().int().min(1).max(100).default(100)
      },
      annotations: { ...readAnnotations, title: "List workspace members" }
    },
    runTool(async ({ cursor, limit }) => {
      const { data, pagination } = await context.client.memberships.list({ cursor, limit });

      return {
        members: data.map((member) => ({
          id: member.id,
          name: member.profile.name,
          email: member.profile.email,
          role: toRoleLabel(member)
        })),
        nextCursor: pagination.nextCursor ?? undefined
      };
    })
  );
};

const commentReadTools = {
  list_comments: registerListComments,
  list_members: registerListMembers,
  list_notifications: registerListNotifications
};
const commentWriteTools = {
  add_comment: registerAddComment,
  suggest_edit: registerSuggestEdit,
  update_comment: registerUpdateComment,
  delete_comment: registerDeleteComment,
  resolve_comment: registerResolveComment,
  apply_suggestion: registerApplySuggestion,
  mark_notifications_read: registerMarkNotificationsRead
};

export { commentReadTools, commentWriteTools, findComment };
