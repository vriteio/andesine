import { type NotificationEmail } from "@andesine/contracts/entities";
import { getRecipientID, setNotificationEmail } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

interface NotificationSettings {
  email: NotificationEmail;
}

const updateNotificationSettings = withAuthorization<
  NotificationSettings,
  undefined,
  NotificationSettings
>({}, async ({ auth, database, input }) => {
  await setNotificationEmail(database, getRecipientID(auth), input.email);

  return { email: input.email };
});

export { updateNotificationSettings };
