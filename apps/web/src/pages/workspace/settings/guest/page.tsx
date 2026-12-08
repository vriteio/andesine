import { ToggleGroup } from "@andesine/components";
import { createAsync, useNavigate, useParams } from "@solidjs/router";
import { type Component, createEffect, createSignal, Show } from "solid-js";
import { TimeAgo } from "#web/components/time-ago";
import { useNotify } from "#web/context/notifications";
import { isMembershipKind, membershipsQuery, rolesQuery } from "#web/lib/data";
import { Notice } from "../extension/notice";
import { FormFooter } from "../form-footer";
import { Setting } from "../setting";
import { GuestGrants } from "../people/guest-grants";
import { GroupMemberships } from "../people/group-memberships";
import { usePersonForm } from "../people/person-form";
import { SettingsSection } from "../settings-section";

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "deactivated", label: "Deactivated" }
];

const GuestSettingsPage: Component = () => {
  const notify = useNotify();
  const navigate = useNavigate();
  const params = useParams<{ membershipID: string; workspaceID?: string }>();
  const members = createAsync(() => membershipsQuery());
  const roles = createAsync(() => rolesQuery());
  const [editedActive, setActive] = createSignal<boolean>();
  const navigateBack = () => navigate(`/${params.workspaceID || ""}/settings/guests`);
  const form = usePersonForm(
    () => params.membershipID,
    { saved: "Guest updated", failed: "Failed to update the guest" },
    navigateBack
  );
  const guest = () => {
    return members()
      ?.filter(isMembershipKind("guest"))
      .find(({ id }) => id === params.membershipID);
  };
  const active = () => editedActive() ?? !guest()?.deactivatedAt;
  const disabled = () => form.saveMutation.isPending;
  const save = () => {
    const changedActive = active() !== !guest()?.deactivatedAt ? active() : undefined;

    form.saveMutation.mutate({ active: changedActive });
  };

  createEffect(() => {
    if (members() && !guest()) {
      notify({ type: "error", text: "Guest not found" });
      navigateBack();
    }
  });

  return (
    <div class="flex min-w-0 flex-col">
      <Show when={guest()?.accessRequestedAt}>
        {(requestedAt) => (
          <div class="mb-3">
            <Notice icon="i-lucide:hand text-gray-400">
              The guest asked for access <TimeAgo date={requestedAt()} />. Set their status to
              Active to restore it.
            </Notice>
          </div>
        )}
      </Show>
      <SettingsSection label="Guest details">
        <Setting
          label="Status"
          description={
            !active()
              ? "Deactivated guests have no access and are not guest seats"
              : "Each active guest is a guest seat"
          }
          fade={false}
        >
          <ToggleGroup
            disabled={!guest() || disabled()}
            value={active() ? "active" : "deactivated"}
            setValue={(value) => value && setActive(value === "active")}
            options={STATUS_OPTIONS}
          />
        </Setting>
        <Setting label="Email" description="The guest's account email" fade={false}>
          <span class="flex min-w-0 truncate text-sm text-gray-400">{guest()?.profile.email}</span>
        </Setting>
        <Setting
          label="Last active"
          description="The guest's last visit to the workspace"
          fade={false}
        >
          <span class="flex min-w-0 text-sm text-gray-400">
            <Show when={guest()?.lastActiveAt} fallback="Never">
              {(lastActiveAt) => <TimeAgo date={lastActiveAt()} />}
            </Show>
          </span>
        </Setting>
      </SettingsSection>
      <GroupMemberships
        groups={form.groups() || []}
        groupIDs={form.groupIDs()}
        disabled={disabled()}
        description="Group access applies to the guest"
        setGroupIDs={form.setGroupIDs}
      />
      <GuestGrants
        grants={form.grants()}
        loading={form.saveMutation.isPending}
        ready={Boolean(form.access()) && Boolean(roles())}
        roles={roles() || []}
        setGrants={form.setGrants}
      />
      <FormFooter
        loading={form.saveMutation.isPending}
        disabled={!guest()}
        onBack={navigateBack}
        onClick={save}
      >
        Save changes
      </FormFooter>
    </div>
  );
};

export default GuestSettingsPage;
