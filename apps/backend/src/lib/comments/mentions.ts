import { MENTION_PATTERN } from "@andesine/document";
import { filterEntryReaders } from "#backend/lib/notifications/readers";
import { type SessionData } from "#backend/lib/policy";

const MAX_MENTIONS = 50;

/** Visitors can't mention, so their tokens stay text; members mention readers of the entry (UUIDs). */
const prepareCommentMentions = async (
  auth: SessionData,
  workspaceID: string,
  entryID: string,
  content: string
): Promise<{ content: string; mentionIDs: string[] }> => {
  if (auth.visitor) return { content: content.replaceAll("@[", "@\\["), mentionIDs: [] };

  const ids = [...new Set([...content.matchAll(MENTION_PATTERN)].map(([, id]) => id))];

  return {
    content,
    mentionIDs: await filterEntryReaders(workspaceID, entryID, ids.slice(0, MAX_MENTIONS))
  };
};

export { prepareCommentMentions };
