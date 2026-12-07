import { notifications } from "@andesine/server/database";
import { toUUID } from "@andesine/contracts/primitives";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getRecipientID } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

interface MarkNotificationsReadInput {
  ids?: string[];
  threadID?: string;
}

const markNotificationsRead = withAuthorization<MarkNotificationsReadInput>(
  {},
  async ({ auth, database, input, workspaceID }) => {
    const filters = [
      eq(notifications.workspaceID, workspaceID),
      eq(notifications.recipientID, getRecipientID(auth)),
      isNull(notifications.readAt)
    ];

    if (input.ids) filters.push(inArray(notifications.id, input.ids.map(toUUID)));
    if (input.threadID) filters.push(eq(notifications.threadID, toUUID(input.threadID)));

    await database
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(...filters));
  }
);

export { markNotificationsRead };
