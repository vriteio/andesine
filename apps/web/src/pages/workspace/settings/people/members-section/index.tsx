import { IconButton } from "@andesine/components";
import { createAsync, revalidate, useNavigate, useParams } from "@solidjs/router";
import { type Component, Show, Suspense, useTransition } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { useDelegationPermissions } from "#web/lib/policy/delegation";
import { TreeSkeleton } from "@andesine/components/tree";
import { Setting } from "../../setting";
import { SettingsSection } from "../../settings-section";
import { InviteList } from "./invite-list";
import { AddListFilter, createListFilters, ListFilterChips } from "../../list-filters";
import { includesText, PERSON_FILTERS } from "../search";
import { WorkspaceMemberList } from "./member-list";
import {
  FREE_MEMBER_LIMIT,
  invitesQuery,
  isMembershipKind,
  membershipsQuery,
  rolesQuery
} from "#web/lib/data";
import type { InvitationSubsectionProps } from "./types";

const InvitationsSubsection: Component<InvitationSubsectionProps> = (props) => {
  const [invitesRefreshing, startInvitesRefresh] = useTransition();
  const refreshInvites = (onRevalidated = () => {}) => {
    void startInvitesRefresh(() => {
      void (async () => {
        await revalidate(invitesQuery.key);
        onRevalidated();
      })();
    });
  };
  return (
    <Show when={props.invites.length > 0}>
      <Setting
        label={props.label ?? "Invitations"}
        description="Invitations remain here until they are accepted or revoked"
        fade={false}
      />
      <div class="relative flex w-full flex-col">
        <Suspense
          fallback={<TreeSkeleton fullWidth itemHeight="2rem" rowCount={2} size="medium" />}
        >
          <InviteList
            invites={props.invites || []}
            roles={props.roles || []}
            invitesRefreshing={invitesRefreshing()}
            refreshInvites={refreshInvites}
          />
        </Suspense>
      </div>
    </Show>
  );
};

const MembersSection: Component = () => {
  const { currentWorkspace, hasPermission } = useWorkspace();
  const { canGrantRole } = useDelegationPermissions();
  const navigate = useNavigate();
  const params = useParams<{ workspaceID?: string }>();
  const members = createAsync(() => membershipsQuery());
  const canManage = () => hasPermission("memberships");
  const isPro = () => currentWorkspace()?.subscriptionPlan === "pro";
  const canManageProFeatures = () => canManage() && isPro();
  const invites = createAsync(async () => (canManage() ? invitesQuery() : []));
  const roles = createAsync(() => rolesQuery());
  const filters = createListFilters(() => [
    ...PERSON_FILTERS,
    {
      key: "role",
      label: "Role",
      icon: "i-lucide:shield",
      options: (roles() || []).map((role) => ({ value: role.id, label: role.name }))
    }
  ]);
  const workspaceMembers = () => (members() || []).filter(isMembershipKind("member"));
  const memberInvites = () => (invites() || []).filter(({ kind }) => kind === "member");
  const canInvite = () => {
    const used = workspaceMembers().length + memberInvites().length;
    const hasSeat = isPro() || used < FREE_MEMBER_LIMIT;
    const hasRole = (roles() || []).some((role) => {
      return canGrantRole(role) && (isPro() || role.baseRole === "admin");
    });

    return canManage() && hasSeat && hasRole;
  };
  const [membersRefreshing, startMembersRefresh] = useTransition();
  const refreshMembers = (onRevalidated = () => {}) => {
    void startMembersRefresh(() => {
      void (async () => {
        await revalidate(membershipsQuery.key);
        onRevalidated();
      })();
    });
  };

  return (
    <SettingsSection>
      <div class="flex flex-col">
        <Setting
          label="Workspace members"
          description="Manage people who have access to this workspace"
          fade={false}
        >
          <div class="flex items-center gap-1">
            <Show when={workspaceMembers().length > 0}>
              <AddListFilter filters={filters} />
            </Show>
            <Show when={canInvite()}>
              <IconButton
                label={() => <span class="px-1">Invite member</span>}
                class="flex-row-reverse pr-1"
                onClick={() => navigate(`/${params.workspaceID || ""}/settings/invite`)}
                iconProps={{ class: "h-4 w-4" }}
                icon="i-lucide:plus"
              />
            </Show>
          </div>
        </Setting>
        <ListFilterChips filters={filters} />
        <div class="relative flex w-full flex-col">
          <Suspense
            fallback={<TreeSkeleton fullWidth itemHeight="2rem" rowCount={2} size="medium" />}
          >
            <WorkspaceMemberList
              matches={(member) => {
                return (
                  filters.matches("name", (name) => includesText(member.profile.name, name)) &&
                  filters.matches("email", (email) => includesText(member.profile.email, email)) &&
                  filters.matches("role", (roleID) => member.roleID === roleID)
                );
              }}
              members={workspaceMembers()}
              roles={roles() || []}
              canManage={canManage()}
              canManageRoles={canManageProFeatures()}
              disabledNonAdmins={!isPro()}
              currentUserID={currentWorkspace()?.userID}
              membersRefreshing={membersRefreshing()}
              refreshMembers={refreshMembers}
            />
          </Suspense>
        </div>
        <Show when={canManage()}>
          <Suspense>
            <InvitationsSubsection invites={memberInvites()} roles={roles() || []} />
          </Suspense>
        </Show>
      </div>
    </SettingsSection>
  );
};

export { InvitationsSubsection, MembersSection };
