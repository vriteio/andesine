import { Select } from "@andesine/components";
import { createAsync, useNavigate, useParams } from "@solidjs/router";
import { type Component, createEffect, createSignal, Show } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { isMembershipKind, membershipsQuery, rolesQuery } from "#web/lib/data";
import { useDelegationPermissions } from "#web/lib/policy/delegation";
import {
  accessesAllRestricted,
  CollectionGrants,
  useHasRestrictedCollections
} from "../people/collection-grants";
import { FormFooter } from "../form-footer";
import { GroupMemberships } from "../people/group-memberships";
import { usePersonForm } from "../people/person-form";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

const MemberSettingsPage: Component = () => {
  const { currentWorkspace } = useWorkspace();
  const hasRestrictedCollections = useHasRestrictedCollections();
  const { canGrantRole } = useDelegationPermissions();
  const notify = useNotify();
  const navigate = useNavigate();
  const params = useParams<{ membershipID: string; workspaceID?: string }>();
  const members = createAsync(() => membershipsQuery());
  const roles = createAsync(() => rolesQuery());
  const [editedRoleID, setRoleID] = createSignal<string>();
  const navigateBack = () => navigate(`/${params.workspaceID || ""}/settings/members`);
  const form = usePersonForm(
    () => params.membershipID,
    { saved: "Member updated", failed: "Failed to update the member" },
    navigateBack
  );
  const member = () => {
    return members()
      ?.filter(isMembershipKind("member"))
      .find(({ id }) => id === params.membershipID);
  };
  const roleID = () => editedRoleID() ?? member()?.roleID ?? "";
  const canManage = () => {
    const currentRole = roles()?.find(({ id }) => id === member()?.roleID);

    return (
      Boolean(currentRole && canGrantRole(currentRole)) &&
      member()?.userID !== currentWorkspace()?.userID
    );
  };
  const selectedRole = () => roles()?.find(({ id }) => id === roleID());
  const showGrants = () => {
    const role = selectedRole();

    return Boolean(role) && hasRestrictedCollections() && !accessesAllRestricted(role!);
  };
  const roleOptions = () => {
    return (roles() || [])
      .filter((role) => canGrantRole(role) || role.id === member()?.roleID)
      .map((role) => ({ label: role.name, value: role.id }));
  };
  const disabled = () => !canManage() || form.saveMutation.isPending;
  const save = () => {
    const changedRoleID = roleID() !== member()?.roleID ? roleID() : undefined;

    form.saveMutation.mutate({ roleID: changedRoleID, grantsHidden: !showGrants() });
  };

  createEffect(() => {
    if (members() && !member()) {
      notify({ type: "error", text: "Member not found" });
      navigateBack();
    }
  });

  return (
    <div class="flex min-w-0 flex-col">
      <SettingsSection label="Member details">
        <Setting label="Email" description="The member's account email" fade={false}>
          <span class="flex min-w-0 truncate text-sm text-gray-400">{member()?.profile.email}</span>
        </Setting>
        <Setting label="Role" description="Permissions across the workspace" fade={false}>
          <Show
            when={canManage()}
            fallback={<span class="text-sm text-gray-400">{selectedRole()?.name}</span>}
          >
            <Select
              class="w-full max-w-48"
              disabled={disabled()}
              options={roleOptions()}
              value={roleID()}
              setValue={(value) => value && setRoleID(value)}
            />
          </Show>
        </Setting>
      </SettingsSection>
      <GroupMemberships
        groups={form.groups() || []}
        groupIDs={form.groupIDs()}
        disabled={form.saveMutation.isPending}
        description="Group access to restricted collections applies to the member"
        setGroupIDs={form.setGroupIDs}
      />
      <Show when={showGrants()}>
        <CollectionGrants
          label="Restricted collections"
          description="Restricted collections the member can open, each with its own role"
          restrictedOnly
          grants={form.grants()}
          loading={form.saveMutation.isPending}
          ready={Boolean(form.access()) && Boolean(roles())}
          roles={roles() || []}
          disabled={!canManage()}
          setGrants={form.setGrants}
        />
      </Show>
      <FormFooter
        loading={form.saveMutation.isPending}
        disabled={!member()}
        onBack={navigateBack}
        onClick={save}
      >
        Save changes
      </FormFooter>
    </div>
  );
};

export default MemberSettingsPage;
