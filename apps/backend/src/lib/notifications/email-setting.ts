import { type DatabaseClient, memberships, notifications } from "@andesine/server/database";
import { type NotificationEmail } from "@andesine/contracts/entities";
import { and, eq, isNull } from "drizzle-orm";

/** Sets the membership's (UUID) email setting; turning it off also stops the pending emails. */
const setNotificationEmail = async (
  database: DatabaseClient,
  membershipID: string,
  email: NotificationEmail
): Promise<void> => {
  await database.transaction(async (transaction) => {
    await transaction
      .update(memberships)
      .set({ notificationEmail: email })
      .where(eq(memberships.id, membershipID));

    if (email !== "off") return;

    await transaction
      .update(notifications)
      .set({ emailedAt: new Date() })
      .where(and(eq(notifications.recipientID, membershipID), isNull(notifications.emailedAt)));
  });
};

export { setNotificationEmail };
