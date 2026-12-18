import { createAsync, revalidate } from "@solidjs/router";
import {
  type Accessor,
  createContext,
  getOwner,
  onCleanup,
  type ParentComponent,
  runWithOwner,
  useContext
} from "solid-js";
import { createStore, produce, reconcile } from "solid-js/store";
import { type WorkspaceEvent } from "#web/lib/api";
import {
  apiKeysQuery,
  groupsQuery,
  invitesQuery,
  membershipsQuery,
  rolesQuery
} from "#web/lib/data";
import { useWorkspace } from "./workspace";

interface AccessState {
  members: Array<Awaited<ReturnType<typeof membershipsQuery>>[number]>;
  invites: Array<Awaited<ReturnType<typeof invitesQuery>>[number]>;
  roles: Array<Awaited<ReturnType<typeof rolesQuery>>[number]>;
  groups: Array<Awaited<ReturnType<typeof groupsQuery>>[number]>;
  apiKeys: Array<Awaited<ReturnType<typeof apiKeysQuery>>[number]>;
}
interface AccessContextValue {
  members: Accessor<AccessState["members"]>;
  invites: Accessor<AccessState["invites"]>;
  roles: Accessor<AccessState["roles"]>;
  groups: Accessor<AccessState["groups"]>;
  apiKeys: Accessor<AccessState["apiKeys"]>;
}

type AccessList = keyof AccessState;

const RETRY_DELAY = 5_000;
const ACCESS_EVENT = /^(membership|invite|role|group|key):/;
const AccessContext = createContext<AccessContextValue>();

const upsert = <T extends { id: string }>(list: T[], item: T) => {
  const index = list.findIndex(({ id }) => id === item.id);

  if (index === -1) list.push(item);
  else Object.assign(list[index], item);
};
/** For partial changes, which can't add an item. */
const merge = <T extends { id: string }>(list: T[], changes: Partial<T> & { id: string }) => {
  const item = list.find(({ id }) => id === changes.id);

  if (item) Object.assign(item, changes);
};
const remove = <T extends { id: string }>(list: T[], ids: string[]) => {
  for (const id of ids) {
    const index = list.findIndex((item) => item.id === id);

    if (index !== -1) list.splice(index, 1);
  }
};

/** Members, invites, roles, groups and API keys, loaded once and updated in place from events. */
const AccessProvider: ParentComponent = (props) => {
  const { currentWorkspace, hasPermission, subscribeToUpdates } = useWorkspace();
  const owner = getOwner();
  const [state, setState] = createStore<AccessState>({
    members: [],
    invites: [],
    roles: [],
    groups: [],
    apiKeys: []
  });
  const sources = new Map<AccessList, Accessor<boolean | undefined>>();
  const retried = new Set<AccessList>();

  let eventCount = 0;

  const isPro = () => currentWorkspace()?.subscriptionPlan === "pro";
  // Created on the first read, so a workspace loads only the lists its pages use.
  const createList = <K extends AccessList>(
    list: K,
    key: string,
    load: () => Promise<AccessState[K]>
  ): Accessor<AccessState[K]> => {
    return () => {
      if (!sources.has(list)) {
        const source = runWithOwner(owner, () => {
          // A failed load keeps the last list, as pages show no error for these lists.
          return createAsync(async () => {
            const loadEventCount = eventCount;

            try {
              setState(list, reconcile(await load(), { key: "id" }) as never);
              retried.delete(list);

              // The loaded list can predate events applied while it loaded.
              if (eventCount !== loadEventCount) void revalidate(key);
            } catch (error) {
              console.error(error);

              if (!retried.has(list)) {
                retried.add(list);
                setTimeout(() => {
                  void revalidate(key);
                }, RETRY_DELAY);
              }
            }

            return true;
          });
        })!;

        sources.set(list, source);
      }

      sources.get(list)!();

      return state[list];
    };
  };
  const members = createList("members", membershipsQuery.key, () => membershipsQuery());
  const invites = createList("invites", invitesQuery.key, async () => {
    return hasPermission("memberships") ? invitesQuery() : [];
  });
  const roles = createList("roles", rolesQuery.key, () => rolesQuery());
  const groups = createList("groups", groupsQuery.key, async () => (isPro() ? groupsQuery() : []));
  const apiKeys = createList("apiKeys", apiKeysQuery.key, async () => {
    return hasPermission("read:api_keys") ? apiKeysQuery() : [];
  });
  const applyEvent = (event: WorkspaceEvent) => {
    if (ACCESS_EVENT.test(event.action)) eventCount += 1;

    switch (event.action) {
      case "membership:add":
      case "membership:update":
        return setState(
          "members",
          produce((list) => upsert(list, event.data))
        );
      case "membership:remove":
        return setState(
          produce<AccessState>((draft) => {
            remove(draft.members, [event.data.id]);

            for (const group of draft.groups) {
              group.memberIDs = group.memberIDs.filter(
                (memberID: string) => memberID !== event.data.id
              );
            }
          })
        );
      // Invite links depend on the viewer, so the event doesn't carry them.
      case "invite:create":
        void revalidate(invitesQuery.key);

        return;
      case "invite:revoke":
        return setState(
          "invites",
          produce((list) => remove(list, [event.data.id]))
        );
      case "role:create":
        return setState(
          "roles",
          produce((list) => upsert(list, event.data))
        );
      case "role:update":
        return setState(
          produce<AccessState>((draft) => {
            merge(draft.roles, event.data);

            if (event.data.name === undefined) return;

            for (const member of draft.members) {
              if (member.roleID === event.data.id) member.roleName = event.data.name;
            }
          })
        );
      // The server moves the role's people to another role.
      case "role:delete":
        setState(
          "roles",
          produce((list) => remove(list, [event.data.id]))
        );

        void revalidate([membershipsQuery.key, invitesQuery.key]);

        return;
      case "group:create":
      case "group:update":
        return setState(
          "groups",
          produce((list) => upsert(list, event.data))
        );
      case "group:members-update":
        return setState(
          "groups",
          produce((list) => merge(list, event.data))
        );
      case "group:delete":
        return setState(
          "groups",
          produce((list) => remove(list, [event.data.id]))
        );
      case "key:create":
        return setState(
          "apiKeys",
          produce((list) => upsert(list, event.data))
        );
      case "key:update":
        return setState(
          "apiKeys",
          produce((list) => merge(list, event.data))
        );
      case "key:delete":
        return setState(
          "apiKeys",
          produce((list) => remove(list, event.data.ids))
        );
      case "key:rotate":
        return setState(
          "apiKeys",
          produce((list) => {
            remove(list, [event.data.previousKeyID]);
            upsert(list, event.data.key);
          })
        );
    }
  };

  onCleanup(subscribeToUpdates(applyEvent));

  return (
    <AccessContext.Provider value={{ members, invites, roles, groups, apiKeys }}>
      {props.children}
    </AccessContext.Provider>
  );
};

const useAccess = () => useContext(AccessContext)!;

export { AccessProvider, useAccess };
