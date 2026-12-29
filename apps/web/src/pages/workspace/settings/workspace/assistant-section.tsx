import { ToggleGroup } from "@andesine/components";
import { createMutation } from "@tanstack/solid-query";
import { type Component } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { client } from "#web/lib/api";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

const SWITCH_OPTIONS = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" }
];

const AssistantSection: Component = () => {
  const notify = useNotify();
  const { currentWorkspace, hasPermission, refreshWorkspaces } = useWorkspace();
  // Pending until the workspace reloads.
  const assistantMutation = createMutation(() => ({
    mutationFn: (assistantEnabled: boolean) => client.workspaces.update({ assistantEnabled }),
    onSuccess: () => refreshWorkspaces(),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to change the assistant setting" });
    }
  }));
  const enabled = () => {
    return assistantMutation.isPending
      ? assistantMutation.variables
      : currentWorkspace()?.assistant.enabled;
  };

  return (
    <SettingsSection label="Assistant">
      <Setting
        label="Ande"
        fade={false}
        description="Members can ask Ande in conversations and comments, and get text suggestions while they write"
      >
        <ToggleGroup
          disabled={
            !hasPermission("workspace") || !currentWorkspace() || assistantMutation.isPending
          }
          value={enabled() === false ? "off" : "on"}
          setValue={(value) => value && assistantMutation.mutate(value === "on")}
          options={SWITCH_OPTIONS}
        />
      </Setting>
    </SettingsSection>
  );
};

export { AssistantSection };
