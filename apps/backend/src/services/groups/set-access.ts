import { toUUID } from "@andesine/contracts/primitives";
import { withAuthorization } from "#backend/lib/policy";
import {
  assertGroup,
  loadGroupUserIDs,
  setPrincipalGrants,
  type CollectionGrant
} from "#backend/lib/grants";

interface SetGroupAccessInput {
  id: string;
  collections: CollectionGrant[];
}
interface SetGroupAccessResult {
  affectedUserIDs: string[];
  /** Collections whose access changed, for events. */
  collectionIDs: string[];
}

/** Replaces a group's grants; restricted ones reach all its people, standard ones its guests. */
const setGroupAccess = withAuthorization<SetGroupAccessInput, undefined, SetGroupAccessResult>(
  {
    permissions: { session: ["memberships"] },
    plan: "pro",
    transaction: "locked-workspace",
    tree: true
  },
  async ({ auth, authorization, database, input, workspaceID }) => {
    const groupID = toUUID(input.id);

    await assertGroup(database, workspaceID, groupID);

    const collectionIDs = await setPrincipalGrants({
      auth,
      authorization,
      database,
      principal: { kind: "group", id: groupID },
      grants: input.collections,
      target: "group"
    });

    return {
      affectedUserIDs: await loadGroupUserIDs(database, workspaceID, [groupID]),
      collectionIDs
    };
  }
);

export { setGroupAccess };
