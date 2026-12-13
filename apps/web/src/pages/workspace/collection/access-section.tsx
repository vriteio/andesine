import { Card, Skeleton } from "@andesine/components";
import clsx from "clsx";
import { type Component, type JSX, Show } from "solid-js";
import { PAGE_TREE_SIZE, Tree, TREE_ROOT_ID, type TreeMap } from "@andesine/components/tree";
import type { Role } from "#web/lib/api";
import { Setting } from "../settings/setting";
import { SettingsSection } from "../settings/settings-section";
import { AccessItem } from "./access-item";
import { AccessList } from "./access-list";
import { type AccessPrincipal, AddAccessMenu } from "./add-access-menu";

interface AccessSectionProps {
  label: string;
  settingLabel?: string;
  description: string;
  emptyText: string;
  emptyIcon: string;
  assigned: AccessPrincipal[];
  unassigned: AccessPrincipal[];
  roleIDs: Record<string, string>;
  pendingIDs: string[];
  roles: Role[];
  getRoles(id: string): Role[];
  ready: boolean;
  disabled: boolean;
  /** Renders without its own section, inside a parent one. */
  nested?: boolean;
  /** Replaces the add menu, e.g. with a collection tree. */
  control?: JSX.Element;
  onUpdate(ids: string[], roleID?: string): void;
}

/** Groups, members or guests with access to a collection, each with a role. */
const AccessSection: Component<AccessSectionProps> = (props) => {
  const tree = (): TreeMap => ({
    [TREE_ROOT_ID]: { items: props.assigned.map(({ id }) => id), levels: [] }
  });

  const body = () => (
    <>
      <Setting
        label={props.settingLabel ?? props.label}
        description={props.description}
        fade={false}
      >
        <Show when={props.ready} fallback={<Skeleton class="h-7 w-full max-w-40 rounded-lg" />}>
          {props.control ?? (
            <AddAccessMenu
              label={props.label}
              loading={props.disabled}
              principals={props.unassigned}
              roles={props.roles}
              onAdd={(id, roleID) => props.onUpdate([id], roleID)}
            />
          )}
        </Show>
      </Setting>
      <AccessList ready={props.ready}>
        <Show
          when={props.assigned.length > 0}
          fallback={
            <Card
              class="flex h-16 items-center justify-center gap-1 rounded-lg bg-base-0 px-2 text-sm text-base-400"
              shade
            >
              <div class={clsx(props.emptyIcon, "h-5.5 w-5.5 text-base-300")} />
              {props.emptyText}
            </Card>
          }
        >
          <div class="relative flex w-full flex-col">
            <Tree
              tree={tree}
              {...PAGE_TREE_SIZE}
              renderItem={(itemID) => {
                const principal = () => props.assigned.find(({ id }) => id === itemID)!;

                return (
                  <AccessItem
                    id={principal().id}
                    icon={principal().icon}
                    label={principal().label}
                    detail={principal().detail}
                    roleID={props.roleIDs[principal().id]}
                    roles={props.getRoles(principal().id)}
                    getRoles={props.getRoles}
                    disabled={props.disabled}
                    loading={props.pendingIDs.includes(principal().id)}
                    onSetRole={props.onUpdate}
                    onRemove={(ids) => props.onUpdate(ids)}
                  />
                );
              }}
            />
          </div>
        </Show>
      </AccessList>
    </>
  );

  return (
    <Show when={!props.nested} fallback={body()}>
      <SettingsSection label={props.label}>{body()}</SettingsSection>
    </Show>
  );
};

export { AccessSection };
