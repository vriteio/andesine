import { commentThreadMutes } from "@andesine/server/database";
import { and, eq } from "drizzle-orm";
import { type CommentThreadTarget, resolveCommentThreadTarget } from "#backend/lib/comments";
import { getRecipientID } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

interface MuteThreadInput {
  threadID: string;
  muted: boolean;
}

const muteThread = withAuthorization<MuteThreadInput, CommentThreadTarget>(
  {
    actions: ({ resolved }) => ({
      entries: [{ action: "entry:read", collectionID: resolved.collectionID }]
    }),
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentThreadTarget(database, workspaceID, input.threadID);
    }
  },
  async ({ auth, database, input, resolved }) => {
    const mute = { threadID: resolved.threadID, membershipID: getRecipientID(auth) };

    if (input.muted) {
      await database.insert(commentThreadMutes).values(mute).onConflictDoNothing();

      return;
    }

    await database
      .delete(commentThreadMutes)
      .where(
        and(
          eq(commentThreadMutes.threadID, mute.threadID),
          eq(commentThreadMutes.membershipID, mute.membershipID)
        )
      );
  }
);

export { muteThread };
