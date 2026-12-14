import { MENTION_PATTERN } from "@andesine/document";
import { filterEntryReaders } from "#backend/lib/notifications/readers";
import { type SessionData } from "#backend/lib/policy";

const MAX_MENTIONS = 50;
// Code spans show mentions as text, so they don't notify.
const CODE_PATTERN = /`[^`]+`/g;

/** Mentioned readers of the entry (UUIDs); visitors' tokens are escaped to text. */
const prepareCommentMentions = async (
  auth: SessionData,
  workspaceID: string,
  entryID: string,
  content: string
): Promise<{ content: string; mentionIDs: string[] }> => {
  if (auth.visitor) return { content: content.replaceAll("@[", "@\\["), mentionIDs: [] };

  const text = content.replace(CODE_PATTERN, " ");
  const ids = [...new Set([...text.matchAll(MENTION_PATTERN)].map(([, id]) => id))];

  return {
    content,
    mentionIDs: await filterEntryReaders(workspaceID, entryID, ids.slice(0, MAX_MENTIONS))
  };
};

export { prepareCommentMentions };
