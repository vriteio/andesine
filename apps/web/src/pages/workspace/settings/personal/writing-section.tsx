import { ToggleGroup } from "@andesine/components";
import { type Component } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { useTextSuggestionsSetting } from "#web/lib/data/text-suggestions";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

const SWITCH_OPTIONS = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" }
];

const WritingSection: Component = () => {
  const { currentSession } = useWorkspace();
  const { textSuggestions, textSuggestionsMutation } = useTextSuggestionsSetting();

  return (
    <SettingsSection label="Writing">
      <Setting
        label="Text suggestions"
        fade={false}
        description="Ande suggests text while you write"
      >
        <ToggleGroup
          disabled={!currentSession() || textSuggestionsMutation.isPending}
          value={textSuggestions() ? "on" : "off"}
          setValue={(value) => value && textSuggestionsMutation.mutate(value === "on")}
          options={SWITCH_OPTIONS}
        />
      </Setting>
    </SettingsSection>
  );
};

export { WritingSection };
