import { CODE_SPAN_PATTERN, MENTION_PATTERN } from "@andesine/document";
import { type CommentThread } from "@andesine/contracts/entities";
import { type DatabaseClient, memberships } from "@andesine/server/database";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "#backend/lib/adapters";
import { loadMemberNames, toMembershipUUIDs } from "#backend/lib/content";
import { type SessionData } from "#backend/lib/policy";

const MAX_MENTIONS = 50;

/** Mentioned active members (UUIDs), as `notify` checks readers; visitors' tokens become text. */
const prepareCommentMentions = async (
  auth: SessionData,
  workspaceID: string,
  content: string
): Promise<{ content: string; mentionIDs: string[] }> => {
  if (auth.visitor) return { content: content.replaceAll("@[", "@\\["), mentionIDs: [] };

  const text = content.replace(CODE_SPAN_PATTERN, " ");
  const ids = toMembershipUUIDs([...text.matchAll(MENTION_PATTERN)].map(([, id]) => id));

  if (!ids.length) return { content, mentionIDs: [] };

  const rows = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.workspaceID, workspaceID),
        inArray(memberships.id, ids.slice(0, MAX_MENTIONS)),
        isNull(memberships.deactivatedAt)
      )
    );

  return { content, mentionIDs: rows.map(({ id }) => id) };
};

const loadThreadNames = (
  database: DatabaseClient,
  workspaceID: string,
  { comments }: CommentThread
): Promise<Map<string, string>> => {
  const memberIDs = comments.flatMap(({ authorID, mentionIDs }) => [
    ...(authorID ? [authorID] : []),
    ...mentionIDs
  ]);

  return loadMemberNames(database, workspaceID, memberIDs);
};

export { loadThreadNames, prepareCommentMentions };
