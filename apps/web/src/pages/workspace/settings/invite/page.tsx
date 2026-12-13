import { useDelegationPermissions } from "#web/lib/policy/delegation";
import { Input, Select, Skeleton, ToggleGroup } from "@andesine/components";
import { createAsync, revalidate, useNavigate, useParams, useSearchParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component, createEffect, createSignal, on, Show } from "solid-js";

import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { client } from "#web/lib/api";
import { FormFooter } from "../form-footer";
import { Setting } from "../setting";
import { SettingsSection } from "../settings-section";
import { NewInviteDialog, type InviteDialogDelivery } from "./new-invite-dialog";
import { groupsQuery, rolesQuery } from "#web/lib/data";
import {
  accessesAllRestricted,
  type CollectionGrant,
  CollectionGrants,
  useHasRestrictedCollections,
  useIsRestrictedGrant
} from "../people/collection-grants";
import { GroupMemberships } from "../people/group-memberships";
import { GuestGrants } from "../people/guest-grants";

interface CreatedInvite {
  id: string;
  link: string;
  delivery: "sent" | "manual" | "failed";
}
interface FailedInvite {
  email: string;
  reason: string;
}
interface InviteInput {
  emails: Array<string | undefined>;
  roleID: string;
  /** Guests' collections, or a member's restricted collections. */
  grants?: CollectionGrant[];
  groupIDs: string[];
}

type InviteMode = "email" | "link" | "bulk";

const EMAIL_PATTERN = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
// Overlaps email sending; the server's workspace lock orders the invites.
const BATCH_SIZE = 5;
// As the server's hourly limit of invitations per workspace.
const MAX_INVITES = 100;

const parseEmails = (text: string): string[] => {
  const emails = text.toLowerCase().split(/[\s,;]+/);

  return [...new Set(emails.filter(Boolean))];
};
const getFailureReason = (error: unknown): string => {
  const code =
    error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : "";

  const hasReadableMessage = code === "FORBIDDEN" || code === "TOO_MANY_REQUESTS";

  if (code === "INVITE_ALREADY_PENDING") return "already invited";
  if (code === "MEMBERSHIP_ALREADY_EXISTS") return "already in the workspace";
  if (hasReadableMessage && error instanceof Error) return error.message;

  return "failed";
};

const InviteSettingsPage: Component = () => {
  const notify = useNotify();
  const { currentWorkspace } = useWorkspace();
  const hasRestrictedCollections = useHasRestrictedCollections();
  const isRestrictedGrant = useIsRestrictedGrant();
  const { canGrantRole } = useDelegationPermissions();
  const navigate = useNavigate();
  const params = useParams<{ workspaceID?: string }>();
  // In the URL, so the page title follows it.
  const [searchParams, setSearchParams] = useSearchParams<{ kind?: string; type?: string }>();
  const roles = createAsync(() => rolesQuery());
  const groups = createAsync(async () => {
    return currentWorkspace()?.subscriptionPlan === "pro" ? groupsQuery() : [];
  });
  const [email, setEmail] = createSignal("");
  const [emailText, setEmailText] = createSignal("");
  const [editedRoleID, setSelectedRoleID] = createSignal<string>();
  const [inviteLink, setInviteLink] = createSignal("");
  const [delivery, setDelivery] = createSignal<InviteDialogDelivery>("sent");
  const [grants, setGrants] = createSignal<CollectionGrant[]>([]);
  const [groupIDs, setGroupIDs] = createSignal<string[]>([]);
  const guest = () => searchParams.kind === "guest";
  const navigateBack = () => {
    navigate(`/${params.workspaceID || ""}/settings/${guest() ? "guests" : "members"}`);
  };
  const mode = (): InviteMode => {
    return searchParams.type === "link" || searchParams.type === "bulk"
      ? searchParams.type
      : "email";
  };
  const setMode = (type: InviteMode) => {
    setSearchParams({ type: type === "email" ? undefined : type }, { replace: true });
  };
  const isPro = () => currentWorkspace()?.subscriptionPlan === "pro";
  const emails = () => {
    return mode() === "bulk"
      ? parseEmails(emailText())
      : [email().trim().toLowerCase()].filter(Boolean);
  };
  // On the Free plan, every member is an admin.
  const availableRoles = () => {
    return (roles() || []).filter((role) => {
      return canGrantRole(role) && (isPro() || role.baseRole === "admin");
    });
  };
  // Derived, not set in an effect, so the server renders a selected role.
  const selectedRoleID = () => {
    const options = availableRoles();

    return options.find(({ id }) => id === editedRoleID())?.id ?? options[0]?.id ?? "";
  };
  const restrictedGrants = () => grants().filter(isRestrictedGrant);
  const showMemberGrants = () => {
    const role = availableRoles().find(({ id }) => id === selectedRoleID());

    return isPro() && Boolean(role) && hasRestrictedCollections() && !accessesAllRestricted(role!);
  };
  const roleOptions = () => {
    return availableRoles().map((role) => ({ label: role.name, value: role.id }));
  };
  const fillError = () => {
    const needsEmails = mode() !== "link";
    const invalidEmail = emails().find((address) => !EMAIL_PATTERN.test(address));

    if (needsEmails && !emails().length) return "Email address is required";
    if (needsEmails && invalidEmail) return `Enter a valid email address: ${invalidEmail}`;
    if (emails().length > MAX_INVITES) return `Invite up to ${MAX_INVITES} addresses at a time`;
    if (guest() && !isPro()) return "Guests are available on the Pro plan";
    if (guest()) return grants().length ? "" : "Add at least one collection";
    if (!selectedRoleID()) return "Select a role";
    if (!availableRoles().some((role) => role.id === selectedRoleID())) {
      return "Select a role within your permissions";
    }

    return "";
  };
  const submitLabel = () => {
    if (mode() === "link") return "Create invite link";

    return emails().length > 1 ? `Send ${emails().length} invitations` : "Send invitation";
  };
  const inviteMutation = createMutation(() => ({
    mutationFn: async (input: InviteInput) => {
      const created: CreatedInvite[] = [];
      const failed: FailedInvite[] = [];
      const failedGroups: string[] = [];
      const invite = async (email?: string) => {
        try {
          const target = email ? { email } : { link: true as const };
          const result = await client.memberships.invite(
            guest()
              ? { ...target, kind: "guest", collections: input.grants }
              : { ...target, roleID: input.roleID, collections: input.grants }
          );

          created.push({
            id: result.inviteID,
            link: result.inviteLink,
            delivery: result.emailDelivery
          });
        } catch (error) {
          console.error(error);
          failed.push({ email: email ?? "", reason: getFailureReason(error) });
        }
      };

      for (let index = 0; index < input.emails.length; index += BATCH_SIZE) {
        await Promise.all(input.emails.slice(index, index + BATCH_SIZE).map(invite));
      }

      // Fresh groups, as each update replaces the group's invitations.
      const addsToGroups = created.length > 0 && input.groupIDs.length > 0;
      const invitedGroups = addsToGroups
        ? await revalidate(groupsQuery.key).then(() => groupsQuery())
        : [];

      for (const group of invitedGroups.filter(({ id }) => input.groupIDs.includes(id))) {
        await client.groups
          .update({
            id: group.id,
            name: group.name,
            memberIDs: group.memberIDs,
            invitationIDs: [...group.invitationIDs, ...created.map(({ id }) => id)]
          })
          .catch((error: unknown) => {
            console.error(error);
            failedGroups.push(group.name);
          });
      }

      return { created, failed, failedGroups };
    },
    onSuccess: async ({ created, failed, failedGroups }) => {
      const sent = created.filter((invite) => invite.delivery === "sent").length;

      if (mode() === "bulk") setEmailText(failed.map((invite) => invite.email).join("\n"));

      await revalidate(["invites", groupsQuery.key]);

      if (created.length === 1 && !failed.length) {
        setDelivery(mode() === "link" ? "link" : created[0].delivery);
        setInviteLink(created[0].link);
      } else if (created.length) {
        notify({
          type: sent === created.length ? "success" : "error",
          text:
            sent === created.length
              ? `Invitations sent: ${sent}`
              : `Invitations created, but ${created.length - sent} of ${created.length} emails weren't sent. Copy their links from ${guest() ? "Guests" : "Members"}.`
        });

        if (!failed.length) navigateBack();
      }

      if (failedGroups.length) {
        notify({
          type: "error",
          text: `Invitations created, but not added to: ${failedGroups.join(", ")}`
        });
      }

      // Last, so it's on top of the notifications.
      if (failed.length) {
        notify({
          type: "error",
          text:
            mode() === "link"
              ? `Couldn't create the link: ${failed[0].reason}`
              : `Couldn't invite ${failed
                  .map((invite) => `${invite.email} (${invite.reason})`)
                  .join(", ")}`
        });
      }
    }
  }));
  const submit = () => {
    const memberGrants = showMemberGrants() ? restrictedGrants() : undefined;

    if (fillError()) return;

    inviteMutation.mutate({
      emails: mode() === "link" ? [undefined] : emails(),
      roleID: selectedRoleID(),
      grants: guest() ? grants() : memberGrants,
      groupIDs: groupIDs()
    });
  };

  // Collections and groups don't carry over between kinds.
  createEffect(
    on(
      guest,
      () => {
        setGrants([]);
        setGroupIDs([]);
      },
      { defer: true }
    )
  );

  return (
    <>
      <NewInviteDialog
        link={inviteLink()}
        delivery={delivery()}
        onClose={() => {
          setInviteLink("");
          navigateBack();
        }}
      />
      <div class="flex min-w-0 flex-col">
        <SettingsSection label="Invitation details">
          <Setting
            label="Invitation type"
            description={
              {
                email: "Send one invitation by email",
                link: "Create a link one person can use",
                bulk: "Send an invitation to each address"
              }[mode()]
            }
            fade={false}
          >
            <ToggleGroup
              wrapperClass="w-full max-w-md"
              itemClass="flex-1"
              disabled={inviteMutation.isPending}
              value={mode()}
              setValue={(value) => setMode(value as InviteMode)}
              options={[
                { value: "email", label: "Email" },
                { value: "link", label: "Link" },
                { value: "bulk", label: "Bulk" }
              ]}
            />
          </Setting>
          <Show when={mode() === "email"}>
            <Setting
              label="Email address"
              description={
                guest()
                  ? "The person outside your team who should receive this invite"
                  : "The teammate who should receive this invite"
              }
              fade={false}
            >
              <Input
                type="email"
                autocomplete="email"
                placeholder="colleague@example.com"
                value={email()}
                setValue={setEmail}
                class="w-full max-w-md"
                onEnter={submit}
              />
            </Setting>
          </Show>
          <Show when={mode() === "bulk"}>
            <Setting
              label="Email addresses"
              description="Separate with commas or new lines"
              fade={false}
            >
              <textarea
                class="w-full max-w-md resize-y rounded-lg bg-base-0 scrollbar-white px-2 py-1 text-[16px] text-base-700 shadow-md shadow-gray-900/8 dark:shadow-black/40 outline outline-1 -outline-offset-1 outline-base-200 ring-offset-1 placeholder:opacity-50 focus:bg-base-100 dark:focus:bg-base-150 focus:outline-1 disabled:shadow-none md:text-sm"
                rows={4}
                autocomplete="email"
                placeholder={"colleague@example.com\nteammate@example.com"}
                disabled={inviteMutation.isPending}
                value={emailText()}
                onInput={(event) => setEmailText(event.currentTarget.value)}
              />
            </Setting>
          </Show>
          <Show when={!guest()}>
            <Setting
              label="Role"
              description={
                isPro()
                  ? "Role assigned when the invitation is accepted"
                  : "On the Free plan, every member is an admin"
              }
              fade={false}
            >
              <Select
                class="w-full max-w-md"
                disabled={inviteMutation.isPending || roleOptions().length === 0}
                options={roleOptions()}
                placeholder="Select a role"
                value={selectedRoleID()}
                setValue={setSelectedRoleID}
              />
            </Setting>
          </Show>
        </SettingsSection>
        <GroupMemberships
          groups={groups() || []}
          groupIDs={groupIDs()}
          disabled={inviteMutation.isPending}
          description={
            guest()
              ? "Group access applies to the guest"
              : "Group access to restricted collections applies to the member"
          }
          setGroupIDs={setGroupIDs}
        />
        <Show when={guest()}>
          <GuestGrants
            grants={grants()}
            loading={inviteMutation.isPending}
            ready={Boolean(roles())}
            roles={roles() || []}
            setGrants={setGrants}
          />
        </Show>
        <Show when={!guest() && showMemberGrants()}>
          <CollectionGrants
            label="Restricted collections"
            description="Restricted collections the member can open, each with its own role"
            restrictedOnly
            grants={restrictedGrants()}
            loading={inviteMutation.isPending}
            ready={Boolean(roles())}
            roles={roles() || []}
            setGrants={setGrants}
          />
        </Show>
        <FormFooter
          loading={inviteMutation.isPending}
          error={fillError()}
          fallback={<Skeleton class="h-7 w-full rounded-lg" />}
          onBack={navigateBack}
          onClick={submit}
        >
          {submitLabel()}
        </FormFooter>
      </div>
    </>
  );
};

export default InviteSettingsPage;
