import { commentThreadMutes, commentThreads } from "@andesine/server/database";
import { toCommentThreadID, toUUID } from "@andesine/contracts/primitives";
import { and, eq } from "drizzle-orm";
import { getRecipientID } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

const listMutedThreads = withAuthorization<{ entryID: string }, undefined, { threadIDs: string[] }>(
  {},
  async ({ auth, database, input, workspaceID }) => {
    const rows = await database
      .select({ id: commentThreadMutes.threadID })
      .from(commentThreadMutes)
      .innerJoin(commentThreads, eq(commentThreads.id, commentThreadMutes.threadID))
      .where(
        and(
          eq(commentThreadMutes.membershipID, getRecipientID(auth)),
          eq(commentThreads.workspaceID, workspaceID),
          eq(commentThreads.entryID, toUUID(input.entryID))
        )
      );

    return { threadIDs: rows.map(({ id }) => toCommentThreadID(id)) };
  }
);

export { listMutedThreads };
