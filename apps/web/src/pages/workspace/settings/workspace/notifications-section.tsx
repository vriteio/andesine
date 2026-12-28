import { Select } from "@andesine/components";
import type { NotificationEmail } from "@andesine/contracts/entities";
import { createAsync } from "@solidjs/router";
import { type Component } from "solid-js";
import {
  EMAIL_OPTIONS,
  notificationSettingsQuery,
  useNotificationEmailMutation
} from "#web/lib/data";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

const NotificationsSection: Component = () => {
  const settings = createAsync(() => notificationSettingsQuery());
  const settingsMutation = useNotificationEmailMutation();

  return (
    <SettingsSection label="Notifications">
      <Setting
        label="Email notifications"
        description="Emails about mentions, replies and assignments in this workspace"
      >
        <Select
          class="w-full max-w-48"
          disabled={!settings() || settingsMutation.isPending}
          options={EMAIL_OPTIONS}
          value={settings()?.email ?? "all"}
          setValue={(value) => settingsMutation.mutate(value as NotificationEmail)}
        />
      </Setting>
    </SettingsSection>
  );
};

export { NotificationsSection };
