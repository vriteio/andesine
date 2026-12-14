import { memberships } from "@andesine/server/database";
import { type NotificationEmail } from "@andesine/contracts/entities";
import { eq } from "drizzle-orm";
import { getRecipientID } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

const getNotificationSettings = withAuthorization<object, undefined, { email: NotificationEmail }>(
  {},
  async ({ auth, database }) => {
    const [membership] = await database
      .select({ email: memberships.notificationEmail })
      .from(memberships)
      .where(eq(memberships.id, getRecipientID(auth)));

    return { email: membership?.email ?? "all" };
  }
);

export { getNotificationSettings };
