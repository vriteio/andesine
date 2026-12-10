import { IconButton, Select, ToggleGroup } from "@andesine/components";
import { type GuestPolicy } from "@andesine/contracts/entities";
import { createAsync, revalidate, useNavigate, useParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component, Show, Suspense, useTransition } from "solid-js";
import { TreeSkeleton } from "@andesine/components/tree";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { client } from "#web/lib/api";
import {
  guestPolicyQuery,
  invitesQuery,
  isMembershipKind,
  membershipsQuery,
  rolesQuery
} from "#web/lib/data";
import { Setting } from "../../setting";
import { SettingsSection } from "../../settings-section";
import { InvitationsSubsection } from "../members-section";
import { GuestList } from "./guest-list";
import type { WorkspaceGuest } from "./types";
import { AddListFilter, createListFilters, ListFilterChips } from "../../list-filters";
import { includesText, PERSON_FILTERS } from "../search";

const FILTERS = [
  ...PERSON_FILTERS,
  {
    key: "status",
    label: "Status",
    icon: "i-lucide:circle-dot",
    options: [
      { value: "active", label: "Active" },
      { value: "deactivated", label: "Deactivated" },
      { value: "requested", label: "Access requested" }
    ]
  }
];
const SWITCH_OPTIONS = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" }
];
const REACTIVATION_OPTIONS = [
  { value: "automatic", label: "Reactivate automatically" },
  { value: "approval", label: "Require approval" }
];

const matchesStatus = (guest: WorkspaceGuest, status: string): boolean => {
  if (status === "active") return !guest.deactivatedAt;
  if (status === "deactivated") return Boolean(guest.deactivatedAt);
  if (status === "requested") return Boolean(guest.accessRequestedAt);

  return true;
};
const GuestsSection: Component = () => {
  const { hasPermission } = useWorkspace();
  const notify = useNotify();
  const navigate = useNavigate();
  const params = useParams<{ workspaceID?: string }>();
  // Before the queries that call it.
  const canManage = () => hasPermission("memberships");
  const members = createAsync(() => membershipsQuery());
  const invites = createAsync(async () => (canManage() ? invitesQuery() : []));
  const roles = createAsync(() => rolesQuery());
  const policy = createAsync(async () => (canManage() ? guestPolicyQuery() : undefined));
  const filters = createListFilters(() => FILTERS);
  const [guestsRefreshing, startGuestsRefresh] = useTransition();
  const guests = () => (members() || []).filter(isMembershipKind("guest"));
  const guestInvites = () => (invites() || []).filter(({ kind }) => kind === "guest");
  const policyMutation = createMutation(() => ({
    mutationFn: (changes: Partial<GuestPolicy>) => client.memberships.updateGuestPolicy(changes),
    onSuccess: () => revalidate(guestPolicyQuery.key),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to change the guest settings" });
    }
  }));
  const shownPolicy = () => {
    const current = policy();

    return current && policyMutation.isPending
      ? { ...current, ...policyMutation.variables }
      : current;
  };
  const policyDisabled = () => !canManage() || !policy() || policyMutation.isPending;
  const refreshGuests = (onRevalidated = () => {}) => {
    void startGuestsRefresh(() => {
      void (async () => {
        await revalidate(membershipsQuery.key);
        onRevalidated();
      })();
    });
  };

  return (
    <SettingsSection>
      <div class="flex flex-col">
        <Show when={canManage()}>
          <Setting
            label="Auto-deactivation"
            description="Guests without activity for 30 days lose access and stop being guest seats"
          >
            <ToggleGroup
              disabled={policyDisabled()}
              value={shownPolicy()?.deactivateInactive === false ? "off" : "on"}
              setValue={(value) => {
                if (value) policyMutation.mutate({ deactivateInactive: value === "on" });
              }}
              options={SWITCH_OPTIONS}
            />
          </Setting>
          <Setting
            label="Returning guests"
            description="What happens when a deactivated guest comes back"
          >
            <Select
              class="w-full max-w-56"
              disabled={policyDisabled()}
              options={REACTIVATION_OPTIONS}
              value={shownPolicy()?.reactivation ?? "automatic"}
              setValue={(value) => {
                policyMutation.mutate({ reactivation: value as GuestPolicy["reactivation"] });
              }}
            />
          </Setting>
        </Show>
        <Setting
          label="Workspace guests"
          description="People outside your team with access to selected collections"
          fade={false}
        >
          <div class="flex items-center gap-1">
            <Show when={guests().length > 0}>
              <AddListFilter filters={filters} />
            </Show>
            <Show when={canManage()}>
              <IconButton
                label={() => <span class="px-1">Invite guest</span>}
                class="flex-row-reverse pr-1"
                onClick={() => {
                  navigate(`/${params.workspaceID || ""}/settings/invite?kind=guest`);
                }}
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
            <GuestList
              matches={(guest) => {
                return (
                  filters.matches("name", (name) => includesText(guest.profile.name, name)) &&
                  filters.matches("email", (email) => {
                    return includesText(guest.profile.email, email);
                  }) &&
                  filters.matches("status", (status) => matchesStatus(guest, status))
                );
              }}
              guests={guests()}
              roles={roles() || []}
              canManage={canManage()}
              guestsRefreshing={guestsRefreshing()}
              refreshGuests={refreshGuests}
            />
          </Suspense>
        </div>
        <Show when={canManage()}>
          <InvitationsSubsection label="Guest invitations" invites={guestInvites()} roles={[]} />
        </Show>
      </div>
    </SettingsSection>
  );
};

export { GuestsSection };
