import { Checkbox, Input, Skeleton, Tooltip } from "@andesine/components";
import { createAsync, revalidate, useNavigate, useParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component, createEffect, createSignal, For, Show, Suspense } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { client } from "#web/lib/api";
import {
  groupAccessQuery,
  groupsQuery,
  invitesQuery,
  membershipsQuery,
  rolesQuery
} from "#web/lib/data";
import { getErrorMessage } from "#web/lib/primitives";
import { applyToggles } from "../people/person-form";
import {
  type CollectionGrant,
  CollectionGrants,
  toGrantKeys,
  useHasRestrictedCollections,
  useIsRestrictedGrant
} from "../people/collection-grants";
import type { InviteDetails, WorkspaceMember } from "../people/members-section/types";
import { FormFooter } from "../form-footer";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";

interface LoadedItem {
  id: string;
}
interface SaveGroupInput {
  id?: string;
  invitationIDs: string[];
  memberIDs: string[];
  name: string;
  collections: CollectionGrant[];
}

const isDuplicateGroupNameError = (error: unknown): boolean => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "GROUP_NAME_DUPLICATE"
  );
};

// Drops IDs the loaded lists no longer have; keeps all while they load.
const keepLoaded = (ids: string[], loaded?: LoadedItem[] | null) => {
  return loaded ? ids.filter((id) => loaded.some((item) => item.id === id)) : ids;
};

const GroupSettingsPage: Component = () => {
  const hasRestrictedCollections = useHasRestrictedCollections();
  const isRestrictedGrant = useIsRestrictedGrant();
  const notify = useNotify();
  const navigate = useNavigate();
  const params = useParams<{ groupID?: string; workspaceID?: string }>();
  // A created group whose access failed, so saving again updates it.
  const [createdID, setCreatedID] = createSignal<string>();
  const [editedName, setGroupName] = createSignal<string>();
  const [groupNameServerError, setGroupNameServerError] = createSignal("");
  const [invitationToggles, setInvitationToggles] = createSignal(new Map<string, boolean>());
  const [memberToggles, setMemberToggles] = createSignal(new Map<string, boolean>());
  const [editedGrants, setGrants] = createSignal<CollectionGrant[]>();
  const groupID = () => params.groupID || createdID() || null;
  const navigateBack = () => navigate(`/${params.workspaceID || ""}/settings/groups`);
  const groups = createAsync(async () => {
    try {
      return await groupsQuery();
    } catch (error) {
      console.error(error);

      return null;
    }
  });
  const members = createAsync(() => membershipsQuery());
  const invitations = createAsync(() => invitesQuery());
  const roles = createAsync(() => rolesQuery());
  const currentGroup = () => {
    return groupID() ? groups()?.find((group) => group.id === groupID()) : null;
  };
  const access = createAsync(async () => {
    return groupID() ? groupAccessQuery(groupID()!) : { collections: [] };
  });
  const groupName = () => editedName() ?? currentGroup()?.name ?? "";
  const selectedInvitationIDs = () => {
    return keepLoaded(
      applyToggles(currentGroup()?.invitationIDs ?? [], invitationToggles()),
      invitations()
    );
  };
  const selectedMemberIDs = () => {
    return keepLoaded(applyToggles(currentGroup()?.memberIDs ?? [], memberToggles()), members());
  };
  const grants = () => editedGrants() ?? access()?.collections ?? [];
  const groupNameError = () => {
    const name = groupName().trim();

    if (!name) return "Group name is required";
    if (name.length > 50) return "Group name must be 50 characters or fewer";
    if (
      groups()?.some((group) => {
        return group.id !== groupID() && group.name.trim().toLowerCase() === name.toLowerCase();
      })
    ) {
      return "A group with this name already exists";
    }

    return groupNameServerError();
  };
  const disabled = () => saveMutation.isPending;
  const standardGrants = () => grants().filter((grant) => !isRestrictedGrant(grant));
  const restrictedGrants = () => grants().filter(isRestrictedGrant);
  const fillError = () => {
    if (params.groupID && groups() && !currentGroup()) return "Group could not be found";
    if (groupNameError()) return groupNameError();

    return "";
  };
  const saveMutation = createMutation(() => ({
    mutationFn: async ({ collections, ...group }: SaveGroupInput) => {
      const { id } = group.id
        ? await client.groups.update({ ...group, id: group.id }).then(() => ({ id: group.id! }))
        : await client.groups.create(group);

      if (!group.id) setCreatedID(id);

      // Unchanged grants aren't sent, so a rename doesn't check them again.
      if (toGrantKeys(collections) !== toGrantKeys(access()?.collections ?? [])) {
        await client.groups.setAccess({ id, collections });
      }
    },
    onSuccess: async () => {
      await revalidate([groupsQuery.key, groupAccessQuery.key]);
      notify({ type: "success", text: params.groupID ? "Group updated" : "Group created" });
      navigateBack();
    },
    onError: (error) => {
      console.error(error);
      if (isDuplicateGroupNameError(error)) {
        setGroupNameServerError("A group with this name already exists");
      }
      void revalidate([groupsQuery.key, groupAccessQuery.key]);
      notify({ type: "error", text: getErrorMessage(error, "Failed to save group") });
    }
  }));
  const memberList = () => (members() || []) as WorkspaceMember[];
  const invitationList = () => (invitations() || []) as InviteDetails[];
  const roleName = (roleID: string) => {
    return roles()?.find((role) => role.id === roleID)?.name || "Unknown role";
  };

  createEffect(() => {
    const availableGroups = groups();
    const group = currentGroup();

    // Only a group opened by its link; one created here shows once the list reloads.
    if (params.groupID && availableGroups !== undefined && !group) {
      notify({
        type: "error",
        text: availableGroups === null ? "Group is unavailable" : "Group not found"
      });
      navigateBack();
    }
  });

  return (
    <div class="flex min-w-0 flex-col">
      <SettingsSection label="Group details">
        <Setting label="Name" description="A clear name for this group" fade={false}>
          <Input
            maxlength={50}
            placeholder="Editors"
            value={groupName()}
            setValue={(name) => {
              setGroupName(name);
              setGroupNameServerError("");
            }}
            disabled={disabled()}
            class="min-w-0"
            slotWrapperClass="w-full max-w-md"
            slot={() => (
              <Show when={groupNameError()}>
                {(error) => (
                  <div class="absolute right-2">
                    <Tooltip content={error()} placement="top">
                      <div
                        class="i-lucide:triangle-alert h-4.5 w-4.5 text-red-500"
                        title={error()}
                        aria-label={error()}
                        tabindex="0"
                      />
                    </Tooltip>
                  </div>
                )}
              </Show>
            )}
          />
        </Setting>
      </SettingsSection>
      <SettingsSection label="People">
        <Suspense
          fallback={
            <>
              <div class="w-full py-1">
                <Skeleton class="h-11 w-full rounded-lg" />
              </div>
              <div class="w-full py-1">
                <Skeleton class="h-11 w-full rounded-lg" />
              </div>
            </>
          }
        >
          <For
            each={memberList()}
            fallback={
              <Setting
                label="No workspace members"
                description="Invite members before adding them to a group"
                fade={false}
              />
            }
          >
            {(member) => {
              const name = () => member.profile.name || member.profile.email;

              return (
                <label class="contents cursor-pointer">
                  <Setting
                    label={
                      <span class="flex min-w-0 items-center gap-1.5">
                        <span class="min-w-0 truncate">{name()}</span>
                        <span class="shrink-0 rounded-md bg-gray-100 border border-gray-200 px-1 py-px text-xs text-gray-500">
                          {member.kind === "guest" ? "Guest" : roleName(member.roleID)}
                        </span>
                      </span>
                    }
                    description={
                      member.profile.email !== name()
                        ? member.profile.email
                        : member.kind === "guest"
                          ? "Workspace guest"
                          : "Workspace member"
                    }
                    fade={false}
                    hover
                  >
                    <Checkbox
                      size="medium"
                      checked={selectedMemberIDs().includes(member.id)}
                      disabled={disabled()}
                      setChecked={(selected) => {
                        setMemberToggles((toggles) => new Map(toggles).set(member.id, selected));
                      }}
                    />
                  </Setting>
                </label>
              );
            }}
          </For>
        </Suspense>
      </SettingsSection>
      <Suspense fallback={<></>}>
        <Show when={invitationList().length > 0}>
          <SettingsSection label="Pending invitations">
            <For each={invitationList()}>
              {(invitation) => (
                <Setting
                  label={
                    <span class="flex min-w-0 items-center gap-1.5">
                      <span class="min-w-0 truncate">{invitation.email ?? "Invite link"}</span>
                      <span class="shrink-0 rounded-md bg-gray-100 border border-gray-200 px-1 py-px text-xs text-gray-500">
                        {invitation.kind === "guest" ? "Guest" : roleName(invitation.roleID)}
                      </span>
                    </span>
                  }
                  description="Will join this group when the invitation is accepted"
                  fade={false}
                  hover
                >
                  <Checkbox
                    size="medium"
                    label={invitation.email ?? "Invite link"}
                    checked={selectedInvitationIDs().includes(invitation.id)}
                    disabled={disabled()}
                    setChecked={(selected) => {
                      setInvitationToggles((toggles) => {
                        return new Map(toggles).set(invitation.id, selected);
                      });
                    }}
                  />
                </Setting>
              )}
            </For>
          </SettingsSection>
        </Show>
      </Suspense>
      <SettingsSection label="Access control">
        <Show when={hasRestrictedCollections()}>
          <CollectionGrants
            nested
            label="Restricted collections"
            description="Restricted collections everyone in the group can access"
            restrictedOnly
            grants={restrictedGrants()}
            otherGrantCount={standardGrants().length}
            loading={saveMutation.isPending}
            ready={Boolean(access()) && Boolean(roles())}
            roles={roles() || []}
            setGrants={(next) => setGrants([...standardGrants(), ...next])}
          />
        </Show>
        <CollectionGrants
          nested
          guests
          label="Guest collection access"
          description="Collections the group's guests can access; members use their role"
          standardOnly
          grants={standardGrants()}
          otherGrantCount={restrictedGrants().length}
          loading={saveMutation.isPending}
          ready={Boolean(access()) && Boolean(roles())}
          roles={roles() || []}
          setGrants={(next) => setGrants([...restrictedGrants(), ...next])}
        />
      </SettingsSection>
      <FormFooter
        loading={saveMutation.isPending}
        error={fillError()}
        fallback={<Skeleton class="h-9 w-full rounded-lg" />}
        onBack={navigateBack}
        onClick={() => {
          saveMutation.mutate({
            id: groupID() || undefined,
            invitationIDs: selectedInvitationIDs(),
            memberIDs: selectedMemberIDs(),
            name: groupName().trim(),
            collections: grants()
          });
        }}
      >
        {groupID() ? "Save changes" : "Create group"}
      </FormFooter>
    </div>
  );
};

export default GroupSettingsPage;
