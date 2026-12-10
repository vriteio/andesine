import { type Card, DropdownArea, DropdownMenu, IconButton } from "@andesine/components";
import { type Role } from "@andesine/contracts/entities";
import clsx from "clsx";
import {
  type Component,
  type ComponentProps,
  createEffect,
  createMemo,
  createSignal,
  Show
} from "solid-js";
import { TimeAgo } from "#web/components/time-ago";
import { TreeItem, useTree } from "@andesine/components/tree";
import { useDelegationPermissions } from "#web/lib/policy/delegation";
import type { WorkspaceGuest } from "./types";

interface GuestItemProps {
  canManage: boolean;
  guest: WorkspaceGuest;
  guests: WorkspaceGuest[];
  loading?: boolean;
  roles: Role[];
  onMakeMember(roleID: string, ids: string[]): void;
  onOpen(): void;
  onRemove(ids: string[]): void;
  onSetActive(active: boolean, ids: string[]): void;
}

const GuestItem: Component<GuestItemProps> = (props) => {
  const { canGrantRole } = useDelegationPermissions();
  const [{ selection }, { setSelection }] = useTree();
  const [menuOpened, setMenuOpened] = createSignal(false);
  const guestName = () => props.guest.profile.name || props.guest.profile.email || "";
  const guestEmail = () => {
    return props.guest.profile.email !== guestName() ? props.guest.profile.email : undefined;
  };
  const deactivated = () => Boolean(props.guest.deactivatedAt);
  const dropdownOptions = createMemo(() => {
    const selectedIDs = selection();
    const isMulti = selectedIDs.length > 1;
    const targetIDs = isMulti ? selectedIDs : [props.guest.id];
    const targets = props.guests.filter(({ id }) => targetIDs.includes(id));
    const active = !targets.every(({ deactivatedAt }) => Boolean(deactivatedAt));

    return [
      ...(!isMulti
        ? [[{ label: "Manage access", icon: "i-lucide:folder-key", onClick: props.onOpen }]]
        : []),
      [
        {
          label: isMulti ? `Make ${targetIDs.length} guests members` : "Make member",
          icon: "i-lucide:user-round-plus",
          items: props.roles.map((role) => ({
            label: role.name,
            disabled: canGrantRole(role)
              ? undefined
              : "You cannot assign roles beyond your own permissions",
            onClick: () => {
              props.onMakeMember(role.id, targetIDs);
              setSelection([]);
            }
          }))
        },
        {
          label: active
            ? isMulti
              ? `Deactivate ${targetIDs.length} guests`
              : "Deactivate"
            : isMulti
              ? `Reactivate ${targetIDs.length} guests`
              : "Reactivate",
          icon: active ? "i-lucide:circle-pause" : "i-lucide:circle-play",
          onClick: () => {
            props.onSetActive(!active, targetIDs);
            setSelection([]);
          }
        }
      ],
      [
        {
          label: isMulti ? `Remove ${targetIDs.length} guests` : "Remove",
          icon: "i-lucide:trash",
          color: "danger" as const,
          shortcut: "$mod+backspace",
          onClick: () => {
            props.onRemove(targetIDs);
            setSelection([]);
          }
        }
      ]
    ];
  });
  const manageable = () => props.canManage && !props.loading;

  createEffect(() => {
    if (menuOpened()) {
      setSelection((selectedIDs) => {
        return selectedIDs.includes(props.guest.id) ? selectedIDs : [props.guest.id];
      });
    }
  });

  return (
    <DropdownArea>
      <TreeItem
        keyboardMenu={manageable() ? dropdownOptions().flat() : []}
        onOpenMenu={() => {
          if (manageable()) setMenuOpened(true);
        }}
        id={props.guest.id}
        label={guestName()}
        topLevel
        checkbox={manageable()}
        selectable={manageable()}
        class={clsx("px-1 py-0.5", props.loading && "animate-pulse")}
        onClick={() => manageable() && props.onOpen()}
        icon={
          <Show
            when={props.guest.profile.image}
            fallback={<div class="i-lucide:id-card h-5.5 w-5.5 text-gray-400" />}
          >
            {(image) => <img src={image()} alt="" class="h-5.5 w-5.5 rounded-md object-cover" />}
          </Show>
        }
        renderLabel={(label) => (
          <div
            class="flex min-w-0 flex-1 items-center gap-1.5"
            title={[guestName(), guestEmail()].filter(Boolean).join(" | ")}
          >
            <div class="min-w-0 max-w-48 truncate">{label}</div>
            <Show when={guestEmail()}>
              <div class="hidden h-4 w-px shrink-0 rounded-full bg-gray-200 md:block" />
              <span class="hidden max-w-48 shrink-0 truncate text-xs text-gray-400 md:inline">
                {guestEmail()}
              </span>
            </Show>
            <Show when={deactivated()}>
              <span class="shrink-0 rounded-md bg-gray-100 border border-gray-200 px-1 py-px text-xs text-gray-500">
                Deactivated
              </span>
            </Show>
            <Show when={props.guest.accessRequestedAt}>
              <span class="shrink-0 rounded-md bg-gray-100 border border-gray-200 px-1 py-px text-xs text-gray-500">
                Access requested
              </span>
            </Show>
            <div class="flex-1" />
            <Show when={!deactivated() && props.guest.lastActiveAt}>
              {(lastActiveAt) => (
                <span class="flex min-w-0 shrink-0 gap-1 text-xs text-gray-400">
                  Active <TimeAgo date={lastActiveAt()} />
                </span>
              )}
            </Show>
          </div>
        )}
        actions={
          <Show when={manageable()}>
            <div onClick={(event: MouseEvent) => event.stopPropagation()}>
              <DropdownMenu
                title={guestName()}
                cardProps={
                  { "class": "w-48", "data-tree-interaction": "" } as Partial<
                    ComponentProps<typeof Card>
                  >
                }
                opened={menuOpened()}
                portal={false}
                setOpened={setMenuOpened}
                trigger={() => (
                  <div
                    class={clsx(
                      !menuOpened() &&
                        !props.loading &&
                        "opacity-20 media-mouse:group-hover:opacity-100"
                    )}
                  >
                    <IconButton
                      icon="i-lucide:ellipsis-vertical"
                      variant="ghost"
                      loading={props.loading}
                      aria-label="Guest actions"
                    />
                  </div>
                )}
                items={dropdownOptions()}
              />
            </div>
          </Show>
        }
      />
    </DropdownArea>
  );
};

export { GuestItem };
