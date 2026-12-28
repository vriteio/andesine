import { ToggleGroup } from "@andesine/components";
import { type Component } from "solid-js";
import { isAutocompleteEnabled, setAutocompleteEnabled } from "#web/lib/autocomplete";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

const SWITCH_OPTIONS = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" }
];

const WritingSection: Component = () => {
  return (
    <SettingsSection label="Writing">
      <Setting
        label="Text suggestions"
        description="Ande suggests text while you write. Applies to this browser."
      >
        <ToggleGroup
          value={isAutocompleteEnabled() ? "on" : "off"}
          setValue={(value) => value && setAutocompleteEnabled(value === "on")}
          options={SWITCH_OPTIONS}
        />
      </Setting>
    </SettingsSection>
  );
};

export { WritingSection };
