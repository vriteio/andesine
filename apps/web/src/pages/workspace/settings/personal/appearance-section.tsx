import { Select } from "@andesine/components";
import type { Theme } from "@andesine/contracts/entities";
import { type Component } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { THEME_OPTIONS, useThemeSetting } from "#web/lib/data/theme";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

const AppearanceSection: Component = () => {
  const { currentSession } = useWorkspace();
  const { theme, themeMutation } = useThemeSetting();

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
