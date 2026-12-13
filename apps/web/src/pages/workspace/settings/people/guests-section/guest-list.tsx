import { Card } from "@andesine/components";
import { type Role } from "@andesine/contracts/entities";
import { useNavigate, useParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import {
  ActionConfirmationDialog,
  type AffectedItem
} from "#web/components/action-confirmation-dialog";
import { PAGE_TREE_SIZE, Tree, TREE_ROOT_ID, type TreeMap } from "@andesine/components/tree";
import { useNotify } from "#web/context/notifications";
import { client } from "#web/lib/api";
import { notifyBulkResult, settleBulkAction } from "#web/lib/primitives";
import { GuestItem } from "./guest-item";
import type { WorkspaceGuest } from "./types";

interface GuestListProps {
  canManage: boolean;
  guests: WorkspaceGuest[];
  guestsRefreshing?: boolean;
  roles: Role[];
  /** Shows only matching guests; actions still see them all. */
  matches(guest: WorkspaceGuest): boolean;
  refreshGuests(onRevalidated?: () => void): void;
}
interface GuestChange {
  ids: string[];
  roleID?: string;
  active?: boolean;
}

type PendingGuestAction =
  | { ids: string[]; type: "remove" }
  | { ids: string[]; roleID: string; type: "make-member" }
  | { ids: string[]; active: boolean; type: "set-active" };

const GuestList: Component<GuestListProps> = (props) => {
  const notify = useNotify();
  const navigate = useNavigate();
  const params = useParams<{ workspaceID?: string }>();
  const [pendingAction, setPendingAction] = createSignal<PendingGuestAction | null>(null);
  const updateMutation = createMutation(() => ({
    mutationFn: ({ ids, roleID, active }: GuestChange) => {
      return settleBulkAction(ids, (id) => {
        return client.memberships.update(roleID ? { id, kind: "member", roleID } : { id, active });
      });
    },
    onSuccess: (result, { roleID, active }) => {
      props.refreshGuests(() => {
        updateMutation.reset();
        notifyBulkResult(
          notify,
          result,
          roleID
            ? {
                done: ["Guest is now a member", "guests are now members"],
                failed: ["Failed to make the guest a member", "guests failed to become members"]
              }
            : active
              ? {
                  done: ["Guest reactivated", "guests reactivated"],
                  failed: ["Failed to reactivate the guest", "guests failed to reactivate"]
                }
              : {
                  done: ["Guest deactivated", "guests deactivated"],
                  failed: ["Failed to deactivate the guest", "guests failed to deactivate"]
                }
        );
      });
    }
  }));
  const removeMutation = createMutation(() => ({
    mutationFn: ({ ids }: { ids: string[] }) => {
      return settleBulkAction(ids, (id) => client.memberships.remove({ id }));
    },
    onSuccess: (result) => {
      props.refreshGuests(() => {
        removeMutation.reset();
        notifyBulkResult(notify, result, {
          done: ["Guest removed", "guests removed"],
          failed: ["Failed to remove the guest", "guests failed to remove"]
        });
      });
    }
  }));
  const pendingIDs = () => {
    const updating = updateMutation.isPending || props.guestsRefreshing;
    const removing = removeMutation.isPending || props.guestsRefreshing;

    return [
      ...(updating ? (updateMutation.variables?.ids ?? []) : []),
      ...(removing ? (removeMutation.variables?.ids ?? []) : [])
    ];
  };
  const shownGuests = () => props.guests.filter(props.matches);
  const guestsTree = createMemo<TreeMap>(() => ({
    [TREE_ROOT_ID]: { items: shownGuests().map((guest) => guest.id), levels: [] }
  }));
  const affectedItems = createMemo<AffectedItem[]>(() => {
    const ids = pendingAction()?.ids || [];

    return props.guests
      .filter((guest) => ids.includes(guest.id))
      .map((guest) => ({
        id: guest.id,
        label: guest.profile.name || guest.profile.email || "",
        detail: guest.profile.name ? guest.profile.email : undefined
      }));
  });
  const count = () => {
    const length = affectedItems().length;

    return length === 1 ? "guest" : `${length} guests`;
  };
  const dialog = () => {
    const action = pendingAction();

    if (action?.type === "make-member") {
      const roleName = props.roles.find((role) => role.id === action.roleID)?.name || "selected";

      return {
        title: `Make ${count()} ${affectedItems().length === 1 ? "a member" : "members"}?`,
        description: `These people get the ${roleName} role and a member seat each. Their collection access as guests is removed.`,
        label: "Make members",
        color: "primary" as const
      };
    }

    if (action?.type === "set-active" && action.active) {
      return {
        title: `Reactivate ${count()}?`,
        description: "These people get their access back. Each one is a guest seat again.",
        label: "Reactivate",
        color: "primary" as const
      };
    }

    if (action?.type === "set-active") {
      return {
        title: `Deactivate ${count()}?`,
        description:
          "These people lose access until an admin reactivates them. Deactivated guests are not guest seats.",
        label: "Deactivate",
        color: "danger" as const
      };
    }

    return {
      title: `Remove ${count()}?`,
      description: "These people will immediately lose access to the workspace.",
      label: "Remove",
      color: "danger" as const
    };
  };
  const confirmPendingAction = () => {
    const action = pendingAction();

    setPendingAction(null);

    if (action?.type === "remove") removeMutation.mutate({ ids: action.ids });

    if (action?.type === "make-member") {
      updateMutation.mutate({ ids: action.ids, roleID: action.roleID });
    }

    if (action?.type === "set-active") {
      updateMutation.mutate({ ids: action.ids, active: action.active });
    }
  };

  return (
    <>
      <Show
        when={shownGuests().length}
        fallback={
          <Card
            class="flex h-16 items-center justify-center gap-1 rounded-lg bg-base-0 px-2 text-sm text-base-400"
            shade
          >
            <div class="i-tabler:users-share h-5.5 w-5.5 text-base-300" />
            {props.guests.length ? "No guests match" : "No guests"}
          </Card>
        }
      >
        <Tree
          keyboard
          tree={guestsTree}
          {...PAGE_TREE_SIZE}
          renderItem={(itemID) => {
            const guest = () => props.guests.find((current) => current.id === itemID)!;

            return (
              <GuestItem
                guest={guest()}
                guests={props.guests}
                roles={props.roles}
                canManage={props.canManage}
                loading={pendingIDs().includes(guest().id)}
                onOpen={() => navigate(`/${params.workspaceID || ""}/settings/guest/${guest().id}`)}
                onMakeMember={(roleID, ids) => {
                  setPendingAction({ ids, roleID, type: "make-member" });
                }}
                onSetActive={(active, ids) => setPendingAction({ ids, active, type: "set-active" })}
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
        action={{ color: dialog().color, label: dialog().label, onClick: confirmPendingAction }}
        onClose={() => setPendingAction(null)}
      />
    </>
  );
};

export { GuestList };
