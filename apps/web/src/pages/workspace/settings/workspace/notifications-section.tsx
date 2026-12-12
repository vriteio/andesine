import { Select } from "@andesine/components";
import type { NotificationEmail } from "@andesine/contracts/entities";
import { createAsync, revalidate } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { client } from "#web/lib/api";
import { notificationSettingsQuery } from "#web/lib/data";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

const EMAIL_OPTIONS = [
  { value: "all", label: "Right away" },
  { value: "daily", label: "Daily summary" },
  { value: "off", label: "Off" }
];

const NotificationsSection: Component = () => {
  const notify = useNotify();
  const settings = createAsync(() => notificationSettingsQuery());
  const settingsMutation = createMutation(() => ({
    mutationFn: (email: NotificationEmail) => client.notifications.updateSettings({ email }),
    onSuccess: () => revalidate(notificationSettingsQuery.key),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to change the notification settings" });
    }
  }));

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
