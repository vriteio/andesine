import { memberships } from "@andesine/server/database";
import { toUUID } from "@andesine/contracts/primitives";
import { withAuthorization } from "#backend/lib/policy";
import { and, eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { loadVisibleGrants, type CollectionGrant } from "#backend/lib/grants";

interface ListMemberAccessInput {
  id: string;
}
interface MemberAccess {
  collections: CollectionGrant[];
}

const listMemberAccess = withAuthorization<ListMemberAccessInput, undefined, MemberAccess>(
  { permissions: { session: ["memberships"], key: ["memberships"] }, tree: true },
  async ({ authorization, database, input, workspaceID }) => {
    const membershipID = toUUID(input.id);
    const [membership] = await database
      .select({ kind: memberships.kind })
      .from(memberships)
      .where(and(eq(memberships.id, membershipID), eq(memberships.workspaceID, workspaceID)));

    if (!membership) throw new ORPCError("NOT_FOUND", { message: "Membership not found" });

    const grants = await loadVisibleGrants(database, authorization, {
      kind: "member",
      id: membershipID
    });

    // Members' grants count on restricted collections only.
    return {
      collections: grants
        .filter(({ restricted }) => membership.kind === "guest" || restricted)
        .map(({ collectionID, roleID }) => ({ collectionID, roleID }))
    };
  }
);

export { listMemberAccess };
