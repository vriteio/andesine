import { createAsync, type Params, useParams } from "@solidjs/router";
import { createEffect, createSignal, onCleanup, untrack } from "solid-js";
import { groupsQuery, membershipsQuery, rolesQuery } from "#web/lib/data";

interface RouteEntityParams extends Params {
  membershipID?: string;
  groupID?: string;
  roleID?: string;
}

/** The route's member, guest, group or role name from the cached lists; none on other routes. */
const loadRouteEntityName = (params: RouteEntityParams) => {
  const { membershipID, groupID, roleID } = params;

  let loadName: Promise<string | undefined> | undefined;

  if (membershipID) {
    loadName = membershipsQuery().then((people) => {
      const person = people.find(({ id }) => id === membershipID);

      return person?.profile.name || person?.profile.email;
    });
  } else if (groupID) {
    loadName = groupsQuery().then((groups) => groups.find(({ id }) => id === groupID)?.name);
  } else if (roleID) {
    loadName = rolesQuery().then((roles) => roles.find(({ id }) => id === roleID)?.name);
  }

  // A failed list only drops the name; its page shows the error.
  return loadName?.then((loaded) => loaded || null).catch(() => null);
};
/** The entity name outside the page's Suspense; loads in an effect, so it never suspends. */
const useRouteEntityName = () => {
  const params = useParams<RouteEntityParams>();
  const [name, setName] = createSignal<string | null>(null);

  createEffect(() => {
    const { membershipID, groupID, roleID } = params;

    let current = true;

    onCleanup(() => (current = false));
    setName(null);
    // Untracked: a query called during navigation updates its version, which would re-run this.
    void untrack(() => loadRouteEntityName({ membershipID, groupID, roleID }))?.then((loaded) => {
      if (current) setName(loaded);
    });
  });

  return name;
};
/** The entity name for the page heading; suspends, so read it only inside the page's Suspense. */
const usePageEntityName = () => {
  const params = useParams<RouteEntityParams>();
  // Other routes return no promise, so they don't suspend; the router's types require one.
  const name = createAsync(() => loadRouteEntityName(params) as Promise<string | null>);
  const entityRoute = () => Boolean(params.membershipID || params.groupID || params.roleID);

  // No promise keeps the resource's last value, so other routes drop it here.
  return () => (entityRoute() ? (name() ?? null) : null);
};

export { usePageEntityName, useRouteEntityName };
