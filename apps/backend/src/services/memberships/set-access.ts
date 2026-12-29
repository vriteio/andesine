import { memberships } from "@andesine/server/database";
import { toUUID, toUserID } from "@andesine/contracts/primitives";
import { withAuthorization } from "#backend/lib/policy";
import { and, eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { setPrincipalGrants, type CollectionGrant } from "#backend/lib/grants";

interface SetMemberAccessInput {
  id: string;
  collections: CollectionGrant[];
}
interface SetMemberAccessResult {
  userID: string;
  /** Collections whose access changed, for events. */
  collectionIDs: string[];
}

const setMemberAccess = withAuthorization<SetMemberAccessInput, undefined, SetMemberAccessResult>(
  {
    permissions: { session: ["memberships"], key: ["memberships"] },
    plan: "pro",
    transaction: "locked-workspace",
    tree: true
  },
  async ({ auth, authorization, database, input, workspaceID }) => {
    const membershipID = toUUID(input.id);
    const [membership] = await database
      .select({ kind: memberships.kind, userID: memberships.userID })
      .from(memberships)
      .where(and(eq(memberships.id, membershipID), eq(memberships.workspaceID, workspaceID)));

    if (!membership || membership.kind === "assistant") {
      throw new ORPCError("NOT_FOUND", { message: "Membership not found" });
    }

    const collectionIDs = await setPrincipalGrants({
      auth,
      authorization,
      database,
      principal: { kind: "member", id: membershipID },
      grants: input.collections,
      target: membership.kind
    });

    return {
      userID: toUserID(membership.userID),
      collectionIDs
    };
  }
);

export { setMemberAccess };
