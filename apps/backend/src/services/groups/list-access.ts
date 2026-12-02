import { toUUID } from "@andesine/contracts/primitives";
import { withAuthorization } from "#backend/lib/policy";
import { assertGroup, loadVisibleGrants, type CollectionGrant } from "#backend/lib/grants";

interface ListGroupAccessInput {
  id: string;
}
interface GroupAccess {
  collections: CollectionGrant[];
}

const listGroupAccess = withAuthorization<ListGroupAccessInput, undefined, GroupAccess>(
  { permissions: { session: ["memberships"] }, plan: "pro", tree: true },
  async ({ authorization, database, input, workspaceID }) => {
    const groupID = toUUID(input.id);

    await assertGroup(database, workspaceID, groupID);

    const grants = await loadVisibleGrants(database, authorization, { kind: "group", id: groupID });

    return { collections: grants.map(({ collectionID, roleID }) => ({ collectionID, roleID })) };
  }
);

export { listGroupAccess };
