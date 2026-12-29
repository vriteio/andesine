import { memberships, oauthClients, roles, users, workspaces } from "@andesine/server/database";
import { getProfileImageURL } from "@andesine/server/assets";
import { db } from "#backend/lib/adapters/postgres";
import { isMultiWorkspaceGrant, type WorkspaceGrant } from "#backend/lib/auth/workspace-grant";
import { getEffectivePlan } from "#backend/lib/billing";
import { config } from "#backend/lib/config";
import { getUserAuthorization, type SessionData } from "#backend/lib/policy";
import { toUUID, toWorkspaceID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, inArray, isNull } from "drizzle-orm";

/** The workspaces of a grant that the person can use now; guests can't use MCP. */
const listGrantedWorkspaces = async (userID: string, grant: WorkspaceGrant) => {
  const rows = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      subscriptionPlan: workspaces.subscriptionPlan,
      baseRole: roles.baseRole
    })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceID))
    .innerJoin(roles, eq(roles.id, memberships.roleID))
    .where(
      and(
        eq(memberships.userID, toUUID(userID)),
        grant === "all" ? undefined : inArray(workspaces.id, grant.map(toUUID)),
        eq(memberships.kind, "member"),
        isNull(workspaces.deletingAt)
      )
    )
    .orderBy(workspaces.name);

  return rows
    .filter((row) => row.baseRole === "admin" || getEffectivePlan(row.subscriptionPlan) === "pro")
    .map(({ id, name }) => ({ id: toWorkspaceID(id), name }));
};
const getIdentity = async (input: { auth: SessionData }) => {
  const { auth } = input;
  const actor = getUserAuthorization(auth);

  if (auth.type === "key" && auth.key) {
    return {
      type: auth.type,
      keyID: auth.key.keyID,
      workspaceID: auth.workspaceID,
      permissions: auth.key.permissions
    };
  }

  if (!actor || (auth.type !== "session" && auth.type !== "oauth")) {
    throw new ORPCError("UNAUTHORIZED");
  }

  const clientID = auth.oauth?.clientID;
  const grant = auth.oauth?.workspaces;
  const isMultiWorkspace = grant !== undefined && isMultiWorkspaceGrant(grant);
  const [[user], [client], grantedWorkspaces] = await Promise.all([
    db
      .select()
      .from(users)
      .where(and(eq(users.id, toUUID(actor.userID)), isNull(users.deletingAt))),
    clientID
      ? db
          .select({ name: oauthClients.name })
          .from(oauthClients)
          .where(eq(oauthClients.clientId, clientID))
      : [],
    isMultiWorkspace ? listGrantedWorkspaces(actor.userID, grant) : undefined
  ]);

  if (!user) throw new ORPCError("UNAUTHORIZED");

  return {
    type: auth.type,
    ...(auth.oauth?.scopes && { scopes: auth.oauth.scopes }),
    ...(grantedWorkspaces ? { workspaces: grantedWorkspaces } : { workspaceID: grant?.[0] }),
    ...(clientID && { client: { id: clientID, name: client?.name || "Unnamed app" } }),
    user: {
      id: actor.userID,
      name: user.name,
      email: user.email,
      image: user.imageAssetID
        ? getProfileImageURL(config.PUBLIC_API_URL, user.imageAssetID)
        : user.image || undefined
    }
  };
};

export { getIdentity };
