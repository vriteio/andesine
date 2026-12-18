import { createAsync, revalidate } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { createSignal } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { useAccess } from "#web/context/access";
import { client } from "#web/lib/api";
import { groupsQuery, membershipAccessQuery, membershipsQuery } from "#web/lib/data";
import { getErrorMessage } from "#web/lib/primitives";
import { type CollectionGrant, toGrantKeys } from "./collection-grants";

interface PersonFormTexts {
  saved: string;
  failed: string;
}
interface PersonChanges {
  roleID?: string;
  active?: boolean;
  /** The grants aren't shown, e.g. for a role that sees every restricted collection. */
  grantsHidden?: boolean;
}

/** Applies toggles to the latest loaded IDs, so others' changes stay. */
const applyToggles = (ids: string[], toggles: Map<string, boolean>): string[] => {
  const kept = ids.filter((id) => toggles.get(id) !== false);
  const added = [...toggles].filter(([, selected]) => selected).map(([id]) => id);

  return [...new Set([...kept, ...added])];
};
const toToggles = (loaded: string[], next: string[]): Map<string, boolean> => {
  return new Map([
    ...next.filter((id) => !loaded.includes(id)).map((id) => [id, true] as const),
    ...loaded.filter((id) => !next.includes(id)).map((id) => [id, false] as const)
  ]);
};
const usePersonForm = (membershipID: () => string, texts: PersonFormTexts, onSaved: () => void) => {
  const notify = useNotify();
  const access = createAsync(() => membershipAccessQuery(membershipID()));
  const { groups } = useAccess();
  const [editedGrants, setGrants] = createSignal<CollectionGrant[]>();
  const [groupToggles, setGroupToggles] = createSignal(new Map<string, boolean>());
  const grants = () => editedGrants() ?? access()?.collections ?? [];
  const loadedGroupIDs = () => {
    return (groups() || [])
      .filter(({ memberIDs }) => memberIDs.includes(membershipID()))
      .map(({ id }) => id);
  };
  const groupIDs = () => applyToggles(loadedGroupIDs(), groupToggles());
  const setGroupIDs = (ids: string[]) => setGroupToggles(toToggles(loadedGroupIDs(), ids));
  const saveMutation = createMutation(() => ({
    // Membership changes last, so a refused grant change doesn't save them.
    mutationFn: async ({ grantsHidden, ...changes }: PersonChanges) => {
      const id = membershipID();
      const changesMembership = changes.roleID !== undefined || changes.active !== undefined;
      const grantsChanged = toGrantKeys(grants()) !== toGrantKeys(access()?.collections ?? []);

      if (!grantsHidden && grantsChanged) {
        await client.memberships.setAccess({ id, collections: grants() });
      }

      // Fresh, as each update replaces the group's people and invitations.
      const freshGroups = await revalidate(groupsQuery.key).then(() => groupsQuery());

      for (const group of freshGroups) {
        const selected = groupToggles().get(group.id) ?? group.memberIDs.includes(id);

        if (selected === group.memberIDs.includes(id)) continue;

        await client.groups.update({
          id: group.id,
          name: group.name,
          invitationIDs: group.invitationIDs,
          memberIDs: selected
            ? [...group.memberIDs, id]
            : group.memberIDs.filter((memberID) => memberID !== id)
        });
      }

      if (changesMembership) await client.memberships.update({ id, ...changes });
    },
    onSuccess: async () => {
      await revalidate([membershipsQuery.key, membershipAccessQuery.key, groupsQuery.key]);
      notify({ type: "success", text: texts.saved });
      onSaved();
    },
    onError: async (error) => {
      console.error(error);
      // A part may have saved before the error.
      await revalidate([membershipsQuery.key, membershipAccessQuery.key, groupsQuery.key]);
      notify({ type: "error", text: getErrorMessage(error, texts.failed) });
    }
  }));

  return { access, groups, grants, setGrants, groupIDs, setGroupIDs, saveMutation };
};

export { applyToggles, usePersonForm };
