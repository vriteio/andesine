import { Card, createRef, ScrollShadow, Spinner } from "@andesine/components";
import { Title } from "#web/components/title";
import { A, createAsync, revalidate, useParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component, createMemo, createSignal, onCleanup, Show } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { client, type Role } from "#web/lib/api";
import {
  type GroupDetails,
  groupsQuery,
  membershipsQuery,
  collectionAccessQuery,
  rolesQuery
} from "#web/lib/data";
import { useCanManageGuests } from "#web/lib/policy/guests";
import { getErrorMessage } from "#web/lib/primitives";
import { accessesAllRestricted, canUseRole } from "../settings/people/collection-grants";
import type { WorkspaceMember } from "../settings/people/members-section/types";
import { SettingsSection } from "../settings/settings-section";
import { AccessSection } from "./access-section";
import { type AccessPrincipal } from "./add-access-menu";

interface RoleAssignments {
  [id: string]: string;
}
interface OptimisticAssignments {
  collectionID: string;
  source: Awaited<ReturnType<typeof collectionAccessQuery>>;
  groups: RoleAssignments;
  members: RoleAssignments;
}
interface PendingAssignments {
  groupIDs?: string[];
  memberIDs?: string[];
}
interface SaveAssignmentsInput {
  collectionID: string;
  groupRoleIDs: RoleAssignments;
  memberRoleIDs: RoleAssignments;
  pendingGroupIDs: string[];
  pendingMemberIDs: string[];
}
type AccessStatus = "allowed" | "denied" | "loading";

const CollectionPage: Component = () => {
  const params = useParams<{ slug?: string; workspaceID?: string }>();
  const notify = useNotify();
  const { content, currentWorkspace, subscribeToUpdates } = useWorkspace();
  const canManageGuests = useCanManageGuests();
  const [scrollableContainerRef, setScrollableContainerRef] = createRef<HTMLElement | null>(null);
  const [optimisticAssignments, setOptimisticAssignments] = createSignal<OptimisticAssignments>();
  const [pendingGroupIDs, setPendingGroupIDs] = createSignal<string[]>([]);
  const [pendingMemberIDs, setPendingMemberIDs] = createSignal<string[]>([]);
  const collectionID = () => params.slug || "";
  const collection = createMemo(() => content.collections.get({ collectionID: collectionID() }));
  const migrationActive = () => {
    return content.hasActiveSchemaMigration(collectionID(), true);
  };
  const isPro = () => currentWorkspace()?.subscriptionPlan === "pro";
  // Inside a restricted collection, only that restricted collection can be granted.
  const restrictionRoot = () => {
    const rootID = content.collections.getRestrictionBoundaryID({ collectionID: collectionID() });

    return rootID && rootID !== collectionID()
      ? content.collections.get({ collectionID: rootID })
      : null;
  };
  const canManageRestricted = () => {
    return (
      isPro() &&
      collection()?.restricted === true &&
      content.canCollection(collectionID(), "collection:manage-restricted-access")
    );
  };
  // On a standard collection, group access reaches only the groups' guests.
  const canManageGroups = () => {
    return collection()?.restricted ? canManageRestricted() : canManageGuests();
  };
  const accessStatus = createMemo<AccessStatus>(() => {
    if (!currentWorkspace() || content.loading()) return "loading";
    if (content.accessLoading() || content.snapshotError() || !collection()) return "loading";
    if (!canManageRestricted() && !canManageGuests()) return "denied";

    return "allowed";
  });
  const data = createAsync(async () => {
    const id = collectionID();

    if (!id || accessStatus() !== "allowed") return null;

    const [assignments, groups, members, roles] = await Promise.all([
      collectionAccessQuery({ collectionID: id }),
      groupsQuery(),
      membershipsQuery(),
      rolesQuery()
    ]);

    return { assignments, collectionID: id, groups, members, roles };
  });
  const title = () => (collection()?.name ? `${collection()?.name} (Access)` : "");
  const accessReady = () => {
    return accessStatus() === "allowed" && data()?.collectionID === collectionID();
  };
  const assignments = () => {
    const loadedData = data();
    const optimistic = optimisticAssignments();

    if (
      optimistic?.collectionID === collectionID() &&
      optimistic?.source === loadedData?.assignments
    ) {
      return optimistic;
    }

    return {
      groups: Object.fromEntries(
        (loadedData?.assignments.groups || []).map(({ groupID, roleID }) => [groupID, roleID])
      ),
      members: Object.fromEntries(
        (loadedData?.assignments.members || []).map(({ memberID, roleID }) => [memberID, roleID])
      )
    };
  };
  const groupRoleIDs = () => assignments().groups;
  const memberRoleIDs = () => assignments().members;
  const allowsRole = (role: Role, guests: boolean) => {
    return role.baseRole !== "admin" && canUseRole(content, role, collectionID(), guests);
  };
  const roles = () => (data()?.roles || []).filter((role) => allowsRole(role, false));
  const guestRoles = () => (data()?.roles || []).filter((role) => allowsRole(role, true));
  const groupRoles = () => (collection()?.restricted ? roles() : guestRoles());
  // Keeps a row's current role, so its name shows.
  const withCurrentRole = (roles: Role[], roleID?: string) => {
    const current = data()?.roles.find((role) => role.id === roleID);

    return current && !roles.includes(current) ? [...roles, current] : roles;
  };
  const allMembers = () => (data()?.members || []) as WorkspaceMember[];
  // Without those who see every restricted collection through their role.
  const members = () => {
    return allMembers().filter((member) => {
      const role = data()?.roles.find(({ id }) => id === member.roleID);

      return member.kind === "member" && !member.admin && !(role && accessesAllRestricted(role));
    });
  };
  const guests = () => allMembers().filter(({ kind }) => kind === "guest");
  const toGroupPrincipal = (group: GroupDetails): AccessPrincipal => ({
    detail: `${group.memberIDs.length} ${group.memberIDs.length === 1 ? "person" : "people"}`,
    icon: "i-tabler:users",
    id: group.id,
    label: group.name
  });
  const toMemberPrincipal = (member: WorkspaceMember): AccessPrincipal => ({
    detail: member.profile.email ?? "",
    icon: member.kind === "guest" ? "i-tabler:user-share" : "i-lucide:id-card",
    id: member.id,
    label: member.profile.name || member.profile.email || ""
  });
  const assignedGroups = () => {
    return (data()?.groups || []).filter((group) => Boolean(groupRoleIDs()[group.id]));
  };
  const assignedMembers = () => members().filter((member) => Boolean(memberRoleIDs()[member.id]));
  const assignedGuests = () => guests().filter((guest) => Boolean(memberRoleIDs()[guest.id]));
  const unassignedGroups = () => {
    return (data()?.groups || [])
      .filter((group) => !groupRoleIDs()[group.id])
      .map(toGroupPrincipal);
  };
  const unassignedMembers = () => {
    return members()
      .filter((member) => !memberRoleIDs()[member.id])
      .map(toMemberPrincipal);
  };
  const unassignedGuests = () => {
    return guests()
      .filter((guest) => !memberRoleIDs()[guest.id])
      .map(toMemberPrincipal);
  };
  const mutation = createMutation(() => ({
    mutationFn: (input: SaveAssignmentsInput) => {
      return client.collections.setAccess({
        id: input.collectionID,
        groups: Object.entries(input.groupRoleIDs).map(([groupID, roleID]) => ({
          groupID,
          roleID
        })),
        members: Object.entries(input.memberRoleIDs).map(([memberID, roleID]) => ({
          memberID,
          roleID
        }))
      });
    },
    onSuccess: async (_result, input) => {
      await revalidate(collectionAccessQuery.keyFor({ collectionID: input.collectionID }));
      notify({ type: "success", text: "Access updated" });
    },
    onError: async (error, input) => {
      console.error(error);
      await revalidate(collectionAccessQuery.keyFor({ collectionID: input.collectionID }));
      notify({ type: "error", text: getErrorMessage(error, "Failed to update access") });
    },
    onSettled: (_result, _error, input) => {
      setPendingGroupIDs((current) => {
        return current.filter((id) => !input.pendingGroupIDs.includes(id));
      });
      setPendingMemberIDs((current) => {
        return current.filter((id) => !input.pendingMemberIDs.includes(id));
      });
    }
  }));
  const save = (
    nextGroupRoleIDs: RoleAssignments,
    nextMemberRoleIDs: RoleAssignments,
    pending: PendingAssignments
  ) => {
    const loadedData = data();
    const nextPendingGroupIDs = pending.groupIDs || [];
    const nextPendingMemberIDs = pending.memberIDs || [];

    if (!loadedData || !accessReady() || mutation.isPending || migrationActive()) return;

    setOptimisticAssignments({
      collectionID: loadedData.collectionID,
      source: loadedData.assignments,
      groups: nextGroupRoleIDs,
      members: nextMemberRoleIDs
    });
    setPendingGroupIDs((current) => [...new Set([...current, ...nextPendingGroupIDs])]);
    setPendingMemberIDs((current) => [...new Set([...current, ...nextPendingMemberIDs])]);
    mutation.mutate({
      collectionID: collectionID(),
      groupRoleIDs: nextGroupRoleIDs,
      memberRoleIDs: nextMemberRoleIDs,
      pendingGroupIDs: nextPendingGroupIDs,
      pendingMemberIDs: nextPendingMemberIDs
    });
  };
  const updateGroupRoles = (ids: string[], roleID?: string) => {
    const nextGroupRoleIDs = { ...groupRoleIDs() };

    for (const id of ids) {
      if (roleID) nextGroupRoleIDs[id] = roleID;
      else delete nextGroupRoleIDs[id];
    }

    save(nextGroupRoleIDs, memberRoleIDs(), { groupIDs: ids });
  };
  const updateMemberRoles = (ids: string[], roleID?: string) => {
    const nextMemberRoleIDs = { ...memberRoleIDs() };

    for (const id of ids) {
      if (roleID) nextMemberRoleIDs[id] = roleID;
      else delete nextMemberRoleIDs[id];
    }

    save(groupRoleIDs(), nextMemberRoleIDs, { memberIDs: ids });
  };

  const unsubscribeFromUpdates = subscribeToUpdates((event) => {
    const queryKeys = new Set<string>();

    if (event.action.startsWith("group:")) queryKeys.add(groupsQuery.key);
    if (event.action.startsWith("membership:")) queryKeys.add(membershipsQuery.key);
    if (event.action.startsWith("role:")) queryKeys.add(rolesQuery.key);
    if (
      event.action === "restricted-assignments:update" &&
      event.data.collectionID === collectionID()
    ) {
      queryKeys.add(collectionAccessQuery.keyFor({ collectionID: collectionID() }));
    }

    if (queryKeys.size > 0) void revalidate([...queryKeys]);
  });

  onCleanup(unsubscribeFromUpdates);

  return (
    <>
      <Title>{title() ? `${title()} | Andesine` : "Andesine"}</Title>
      <Show when={accessStatus() !== "loading"} fallback={<Spinner class="m-auto text-gray-200" />}>
        <div class="flex w-full flex-1 overflow-hidden px-1">
          <div class="relative flex h-full w-full overflow-hidden">
            <ScrollShadow scrollableContainerRef={scrollableContainerRef} />
            <div class="relative z-0 w-full overflow-auto" ref={setScrollableContainerRef}>
              <div class="flex w-full flex-col items-center px-2.5 pb-5 pt-5 md:px-10 md:pb-10 md:pt-9">
                <div class="relative flex w-full max-w-[44rem] flex-col">
                  <h1 class="mb-3 text-4xl font-semibold md:text-5xl">{title()}</h1>
                  <Show
                    when={accessStatus() !== "denied"}
                    fallback={
                      <Card
                        class="flex h-16 items-center justify-center gap-1 rounded-lg bg-gray-50 px-2 text-sm text-gray-400"
                        shade
                      >
                        <div class="i-lucide:lock h-5.5 w-5.5 text-gray-300" />
                        Access cannot be managed for this collection.
                      </Card>
                    }
                  >
                    <Show when={migrationActive()}>
                      <Card
                        class="mb-4 flex h-16 items-center justify-center gap-1 rounded-lg bg-gray-50 px-2 text-sm text-gray-400"
                        shade
                      >
                        <div class="i-tabler:pyramid h-5.5 w-5.5 text-gray-300" />
                        Schema migration in progress. Access settings are read only.
                      </Card>
                    </Show>
                    <Show
                      when={!restrictionRoot()}
                      fallback={
                        <Card
                          class="flex h-16 items-center justify-center gap-1 rounded-lg bg-gray-50 px-2 text-sm text-gray-400"
                          shade
                        >
                          <div class="i-lucide:lock h-5.5 w-5.5 text-gray-300" />
                          Access is managed on its restricted collection,
                          <A
                            href={`/${params.workspaceID || ""}/${restrictionRoot()?.id ?? ""}`}
                            class="underline decoration-gray-300 @hover:decoration-gray-400"
                          >
                            {restrictionRoot()?.name}
                          </A>
                        </Card>
                      }
                    >
                      <SettingsSection label="Access control">
                        <Show when={canManageGroups()}>
                          <AccessSection
                            nested
                            label="Groups"
                            description={
                              collection()?.restricted
                                ? "Everyone in these groups can access this collection"
                                : "Guests in these groups can access this collection"
                            }
                            emptyText="No groups with access"
                            emptyIcon="i-tabler:users-group"
                            assigned={assignedGroups().map(toGroupPrincipal)}
                            unassigned={unassignedGroups()}
                            roleIDs={groupRoleIDs()}
                            pendingIDs={pendingGroupIDs()}
                            roles={groupRoles()}
                            getRoles={(id) => withCurrentRole(groupRoles(), groupRoleIDs()[id])}
                            ready={accessReady()}
                            disabled={mutation.isPending || migrationActive()}
                            onUpdate={updateGroupRoles}
                          />
                        </Show>
                        <Show when={canManageRestricted()}>
                          <AccessSection
                            nested
                            label="Members"
                            description="Members who can access this restricted collection"
                            emptyText="No members with access"
                            emptyIcon="i-lucide:users"
                            assigned={assignedMembers().map(toMemberPrincipal)}
                            unassigned={unassignedMembers()}
                            roleIDs={memberRoleIDs()}
                            pendingIDs={pendingMemberIDs()}
                            roles={roles()}
                            getRoles={(id) => withCurrentRole(roles(), memberRoleIDs()[id])}
                            ready={accessReady()}
                            disabled={mutation.isPending || migrationActive()}
                            onUpdate={updateMemberRoles}
                          />
                        </Show>
                        <Show when={canManageGuests()}>
                          <AccessSection
                            nested
                            label="Guests"
                            description="Guests who can access this collection"
                            emptyText="No guests with access"
                            emptyIcon="i-tabler:users-share"
                            assigned={assignedGuests().map(toMemberPrincipal)}
                            unassigned={unassignedGuests()}
                            roleIDs={memberRoleIDs()}
                            pendingIDs={pendingMemberIDs()}
                            roles={guestRoles()}
                            getRoles={(id) => withCurrentRole(guestRoles(), memberRoleIDs()[id])}
                            ready={accessReady()}
                            disabled={mutation.isPending || migrationActive()}
                            onUpdate={updateMemberRoles}
                          />
                        </Show>
                      </SettingsSection>
                    </Show>
                  </Show>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Show>
    </>
  );
};

export default CollectionPage;
