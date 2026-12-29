import { assistantConversations } from "@andesine/server/database";
import { lt } from "drizzle-orm";
import { db } from "../database";

const CONVERSATION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const removeOldConversations = async (): Promise<void> => {
  await db
    .delete(assistantConversations)
    .where(lt(assistantConversations.updatedAt, new Date(Date.now() - CONVERSATION_RETENTION_MS)));
};

export { removeOldConversations };
