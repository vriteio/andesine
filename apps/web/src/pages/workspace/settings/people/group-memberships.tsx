import { Checkbox } from "@andesine/components";
import { type Component, For, Show } from "solid-js";
import { type GroupDetails } from "#web/lib/data";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

interface GroupMembershipsProps {
  groups: GroupDetails[];
  groupIDs: string[];
  description: string;
  disabled?: boolean;
  setGroupIDs(groupIDs: string[]): void;
}

const GroupMemberships: Component<GroupMembershipsProps> = (props) => {
  const toggle = (groupID: string, selected: boolean) => {
    props.setGroupIDs(
      selected ? [...props.groupIDs, groupID] : props.groupIDs.filter((id) => id !== groupID)
    );
  };

  return (
    <Show when={props.groups.length > 0}>
      <SettingsSection label="Groups">
        <For each={props.groups}>
          {(group) => (
            <label class="contents cursor-pointer">
              <Setting label={group.name} description={props.description} fade={false} hover>
                <Checkbox
                  size="medium"
                  label={group.name}
                  checked={props.groupIDs.includes(group.id)}
                  disabled={props.disabled}
                  setChecked={(selected) => toggle(group.id, selected)}
                />
              </Setting>
            </label>
          )}
        </For>
      </SettingsSection>
    </Show>
  );
};

export { GroupMemberships };
