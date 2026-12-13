import { Card } from "@andesine/components";
import { useNavigate, useParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import { PAGE_TREE_SIZE, Tree, TREE_ROOT_ID, type TreeMap } from "@andesine/components/tree";
import { useNotify } from "#web/context/notifications";
import { notifyBulkResult, settleBulkAction } from "#web/lib/primitives";
import { client } from "#web/lib/api";
import {
  ActionConfirmationDialog,
  type AffectedItem
} from "#web/components/action-confirmation-dialog";
import { MemberItem } from "./member-item";
import type { WorkspaceMember, WorkspaceMemberListProps } from "./types";

type PendingMemberAction =
  | { ids: string[]; type: "remove" }
  | { ids: string[]; type: "make-guest" }
  | { ids: string[]; roleID: string; type: "update-role" };

const WorkspaceMemberList: Component<WorkspaceMemberListProps> = (props) => {
  const notify = useNotify();
  const navigate = useNavigate();
  const params = useParams<{ workspaceID?: string }>();
  const [pendingAction, setPendingAction] = createSignal<PendingMemberAction | null>(null);
  const updateRoleMutation = createMutation(() => ({
    mutationFn: ({ ids, roleID }: { ids: string[]; roleID: string }) => {
      return settleBulkAction(ids, (id) => client.memberships.update({ id, roleID }));
    },
    onSuccess: (result) => {
      result.failed.forEach(({ error }) => console.error(error));
      props.refreshMembers(() => {
        updateRoleMutation.reset();

        if (result.successful.length > 0) {
          notify({
            type: "success",
            text:
              result.successful.length > 1
                ? `${result.successful.length} member roles updated`
                : "Member role updated"
          });
        }

        if (result.failed.length > 0) {
          notify({
            type: "error",
            text:
              result.failed.length > 1
                ? `${result.failed.length} member roles failed to update`
                : "Failed to update member role"
          });
        }
      });
    }
  }));
  const removeMutation = createMutation(() => ({
    mutationFn: ({ ids }: { ids: string[] }) => {
      return settleBulkAction(ids, (id) => client.memberships.remove({ id }));
    },
    onSuccess: (result) => {
      result.failed.forEach(({ error }) => console.error(error));
      props.refreshMembers(() => {
        removeMutation.reset();

        if (result.successful.length > 0) {
          notify({
            type: "success",
            text:
              result.successful.length > 1
                ? `${result.successful.length} members removed`
                : "Member removed"
          });
        }

        if (result.failed.length > 0) {
          notify({
            type: "error",
            text:
              result.failed.length > 1
                ? `${result.failed.length} members failed to remove`
                : "Failed to remove member"
          });
        }
      });
    }
  }));
  const makeGuestMutation = createMutation(() => ({
    mutationFn: ({ ids }: { ids: string[] }) => {
      return settleBulkAction(ids, (id) => client.memberships.update({ id, kind: "guest" }));
    },
    onSuccess: (result) => {
      props.refreshMembers(() => {
        makeGuestMutation.reset();
        notifyBulkResult(notify, result, {
          done: ["Member is now a guest", "members are now guests"],
          failed: ["Failed to make the member a guest", "members failed to become guests"]
        });
      });
    }
  }));
  const optimisticMembers = createMemo<Array<WorkspaceMember & { optimistic?: boolean }>>(() => {
    if ((removeMutation.isPending || props.membersRefreshing) && removeMutation.variables) {
      return props.members.filter((member) => !removeMutation.variables!.ids.includes(member.id));
    }

    if ((makeGuestMutation.isPending || props.membersRefreshing) && makeGuestMutation.variables) {
      return props.members.filter((member) => {
        return !makeGuestMutation.variables!.ids.includes(member.id);
      });
    }

    if ((updateRoleMutation.isPending || props.membersRefreshing) && updateRoleMutation.variables) {
      return props.members.map((member) => {
        if (updateRoleMutation.variables!.ids.includes(member.id)) {
          return { ...member, roleID: updateRoleMutation.variables!.roleID, optimistic: true };
        }

        return member;
      });
    }

    return props.members;
  });
  const shownMembers = () => optimisticMembers().filter(props.matches);
  const membersTree = createMemo<TreeMap>(() => ({
    [TREE_ROOT_ID]: {
      items: shownMembers().map((member) => member.id),
      levels: []
    }
  }));
  const affectedMembers = createMemo(() => {
    const ids = pendingAction()?.ids || [];

    return props.members.filter((member) => ids.includes(member.id));
  });
  const affectedItems = createMemo<AffectedItem[]>(() => {
    return affectedMembers().map((member) => ({
      detail:
        member.profile.email !== (member.profile.name || member.profile.email)
          ? member.profile.email
          : undefined,
      id: member.id,
      label: member.profile.name || member.profile.email || ""
    }));
  });
  const affectsCurrentUser = () => {
    return affectedMembers().some((member) => member.userID === props.currentUserID);
  };
  const pendingRole = () => {
    const action = pendingAction();

    return action?.type === "update-role"
      ? props.roles.find((role) => role.id === action.roleID)
      : undefined;
  };
  const dialog = () => {
    const count = affectedItems().length;

    if (pendingAction()?.type === "remove") {
      return {
        title: `Remove ${count === 1 ? "member" : `${count} members`}?`,
        description: "These people will immediately lose access to the workspace.",
        label: "Remove",
        color: "danger" as const
      };
    }

    if (pendingAction()?.type === "make-guest") {
      return {
        title: count === 1 ? "Make member a guest?" : `Make ${count} members guests?`,
        description:
          "These people will keep only their access to restricted collections they were granted. Each guest is a guest seat.",
        label: "Make guests",
        color: "primary" as const
      };
    }

    return {
      title: `Assign ${pendingRole()?.name || "role"}?`,
      description: `These people will receive the ${pendingRole()?.name || "selected"} role and its permissions.`,
      label: "Assign role",
      color: "primary" as const
    };
  };
  const confirmPendingAction = () => {
    const action = pendingAction();

    if (!action) return;

    setPendingAction(null);
    if (action.type === "remove") {
      removeMutation.mutate({ ids: action.ids });
    } else if (action.type === "make-guest") {
      makeGuestMutation.mutate({ ids: action.ids });
    } else {
      updateRoleMutation.mutate({ ids: action.ids, roleID: action.roleID });
    }
  };

  return (
    <>
      <Show
        when={shownMembers().length}
        fallback={
          <Card
            class="flex h-16 items-center justify-center gap-1 rounded-lg bg-base-0 px-2 text-sm text-base-400"
            shade
          >
            <div class="i-lucide:users h-5.5 w-5.5 text-base-300" />
            {optimisticMembers().length ? "No members match" : "No workspace members"}
          </Card>
        }
      >
        <Tree
          keyboard
          tree={membersTree}
          {...PAGE_TREE_SIZE}
          renderItem={(itemID) => {
            const member = () => optimisticMembers().find((current) => current.id === itemID)!;

            return (
              <MemberItem
                member={member()}
                members={props.members}
                roles={props.roles}
                canManage={props.canManage}
                canManageRoles={props.canManageRoles}
                disabled={!member().admin && props.disabledNonAdmins}
                currentUser={member().userID === props.currentUserID}
                loading={member().optimistic}
                onUpdateRole={(roleID, ids) =>
                  setPendingAction({ ids, roleID, type: "update-role" })
                }
                onMakeGuest={(ids) => setPendingAction({ ids, type: "make-guest" })}
                onOpen={() => {
                  navigate(`/${params.workspaceID || ""}/settings/member/${member().id}`);
                }}
                onRemove={(ids) => setPendingAction({ ids, type: "remove" })}
              />
            );
          }}
        />
      </Show>
      <ActionConfirmationDialog
        opened={Boolean(pendingAction())}
        title={dialog().title}
        description={dialog().description}
        affected={affectedItems()}
        warning={
          affectsCurrentUser()
            ? pendingAction()?.type === "remove"
              ? "This includes you. You will immediately lose access to this workspace."
              : "This includes you. Your workspace access may change immediately."
            : undefined
        }
        action={{ color: dialog().color, label: dialog().label, onClick: confirmPendingAction }}
        onClose={() => setPendingAction(null)}
      />
    </>
  );
};

export { WorkspaceMemberList };
