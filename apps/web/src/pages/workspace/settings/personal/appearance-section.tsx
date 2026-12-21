import { Select } from "@andesine/components";
import type { Theme } from "@andesine/contracts/entities";
import { revalidate } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { authClient } from "#web/lib/api";
import { applyTheme } from "#web/lib/theme";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

const THEME_OPTIONS = [
  { value: "auto", label: "System", icon: "i-lucide:monitor" },
  { value: "light", label: "Light", icon: "i-lucide:sun" },
  { value: "dark", label: "Dark", icon: "i-lucide:moon" }
];

const AppearanceSection: Component = () => {
  const notify = useNotify();
  const { currentSession } = useWorkspace();
  const theme = () => currentSession()?.user.theme ?? "auto";
  const themeMutation = createMutation(() => ({
    mutationFn: async (value: Theme) => {
      applyTheme(value);

      const { error } = await authClient.updateUser({ theme: value });

      if (error) throw error;
    },
    onSuccess: () => revalidate("sessions"),
    onError: (error) => {
      console.error(error);
      applyTheme(theme());
      notify({ type: "error", text: "Failed to change the theme" });
    }
  }));

  return (
    <SettingsSection label="Appearance">
      <Setting label="Theme" description="Color theme of the app on all your devices" fade={false}>
        <Select
          class="w-full max-w-48"
          disabled={!currentSession() || themeMutation.isPending}
          options={THEME_OPTIONS}
          value={themeMutation.isPending ? themeMutation.variables : theme()}
          setValue={(value) => themeMutation.mutate(value as Theme)}
        />
      </Setting>
    </SettingsSection>
  );
};

export { AppearanceSection };
