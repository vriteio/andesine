import { ORPCError } from "@orpc/server";
import { db } from "#backend/lib/adapters";
import { setNotificationEmail, verifyUnsubscribeToken } from "#backend/lib/notifications";

/** For email links, without a session. */
const unsubscribeFromNotifications = async (input: { token: string }): Promise<void> => {
  const membershipID = verifyUnsubscribeToken(input.token);

  if (!membershipID) throw new ORPCError("BAD_REQUEST", { message: "Invalid unsubscribe link" });

  await setNotificationEmail(db, membershipID, "off");
};

export { unsubscribeFromNotifications };
