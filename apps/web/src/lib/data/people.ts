import { createMutation } from "@tanstack/solid-query";
import { query, revalidate } from "@solidjs/router";
import { client, type Group, type Membership, type Permission } from "#web/lib/api";
import { useNotify } from "#web/context/notifications";
import { getErrorMessage } from "#web/lib/primitives";

interface GroupDetails extends Group {
  invitationIDs: string[];
  memberIDs: string[];
}

interface CollectionAccessQueryInput {
  collectionID: string;
}

interface RoleMutationsInput {
  navigateBack(): void;
  setDuplicateNameError(message: string): void;
}

const collectPages = async <T>(
  getPage: (cursor?: string) => Promise<{ data: T[]; pagination: { nextCursor: string | null } }>
): Promise<T[]> => {
  const data: T[] = [];
  let cursor: string | undefined;

  do {
    const page = await getPage(cursor);
    data.push(...page.data);
    cursor = page.pagination.nextCursor ?? undefined;
  } while (cursor);

  return data;
};
/** Managers' lists have each person's kind and role; guests' lists leave them out. */
const isMembershipKind = (kind: Membership["kind"]) => {
  return <T extends Partial<Membership>>(person: T): person is T & Membership => {
    return person.kind === kind;
  };
};
const membershipsQuery = query(
  () => collectPages((cursor) => client.memberships.list({ cursor, limit: 100 })),
  "memberships"
);
const invitesQuery = query(
  () => collectPages((cursor) => client.memberships.listInvites({ cursor, limit: 100 })),
  "invites"
);
const ASSISTANT_PROFILE = { name: "Ande", image: "/favicon.svg" };

const rolesQuery = query(() => client.roles.list(), "roles");
const groupsQuery = query(() => client.groups.list(), "groups");
const guestPolicyQuery = query(() => client.memberships.getGuestPolicy(), "guest-policy");
const membershipAccessQuery = query((membershipID: string) => {
  return client.memberships.listAccess({ id: membershipID });
}, "membership-access");
const groupAccessQuery = query((groupID: string) => {
  return client.groups.listAccess({ id: groupID });
}, "group-access");
const collectionAccessQuery = query((input: CollectionAccessQueryInput) => {
  return client.collections.listAccess({ id: input.collectionID });
}, "collection-access");

const isDuplicateRoleNameError = (error: unknown) => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ROLE_NAME_DUPLICATE"
  );
};

const useRoleMutations = (input: RoleMutationsInput) => {
  const notify = useNotify();
  const handleError = (error: unknown, action: "create" | "update") => {
    console.error(error);
    const duplicate = isDuplicateRoleNameError(error);
    if (duplicate) input.setDuplicateNameError("A role with this name already exists");
    notify({
      type: "error",
      text: duplicate
        ? "A role with this name already exists"
        : getErrorMessage(error, `Failed to ${action} role`)
    });
  };
  const createRoleMutation = createMutation(() => ({
    mutationFn: (variables: { name: string; permissions: Permission[] }) =>
      client.roles.create(variables),
    onSuccess: async () => {
      await revalidate(rolesQuery.key);
      notify({ type: "success", text: "Role created" });
      input.navigateBack();
    },
    onError: (error) => handleError(error, "create")
  }));
  const updateRoleMutation = createMutation(() => ({
    mutationFn: (variables: { id: string; name: string; permissions: Permission[] }) =>
      client.roles.update(variables),
    onSuccess: async () => {
      await revalidate([rolesQuery.key, membershipsQuery.key]);
      notify({ type: "success", text: "Role updated" });
      input.navigateBack();
    },
    onError: (error) => handleError(error, "update")
  }));

  return { createRoleMutation, updateRoleMutation };
};

export {
  ASSISTANT_PROFILE,
  isMembershipKind,
  groupAccessQuery,
  membershipAccessQuery,
  guestPolicyQuery,
  groupsQuery,
  invitesQuery,
  membershipsQuery,
  collectionAccessQuery,
  rolesQuery,
  useRoleMutations
};
export type { GroupDetails };
