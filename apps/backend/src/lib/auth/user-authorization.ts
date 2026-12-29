import { memberships, roles, users, workspaces } from "@andesine/server/database";
import { db, redis } from "#backend/lib/adapters";
import { getEffectivePlan } from "#backend/lib/billing";
import {
  toMembershipID,
  toRoleID,
  toUserID,
  toUUID,
  toWorkspaceID,
  publicID
} from "@andesine/contracts/primitives";
import { getUserSessionCacheKey, parseSessionData, type SessionData } from "#backend/lib/policy";
import { and, eq, isNull } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { CLI_CLIENT_ID } from "./oauth";
import { isMultiWorkspaceGrant, isWorkspaceGranted, type WorkspaceGrant } from "./workspace-grant";

interface UserAuthorizationInput {
  userID: string;
  type: "session" | "oauth";
  headers: Headers;
  requireWorkspace?: boolean;
  oauth?: OAuthTokenDetails;
  /** A check that isn't the user's own activity, e.g. of an open editor; records none. */
  passive?: boolean;
}
interface OAuthTokenDetails {
  clientID: string;
  clientName?: string;
  scopes: string[];
  /** Set for MCP tokens. */
  workspaces?: WorkspaceGrant;
}

const SESSION_TTL = 300;
const GUEST_ACTIVITY_INTERVAL = 60 * 60 * 1000;
const tryResolveUUID = (id: string | undefined | null) => {
  if (!id) return null;
  try {
    return toUUID(id);
  } catch {
    return null;
  }
};
const resolveOAuthWorkspaceID = (value: string | null, grant?: WorkspaceGrant): string => {
  const onlyWorkspaceID = grant && !isMultiWorkspaceGrant(grant) ? grant[0] : null;
  const requestedWorkspaceID = value ?? onlyWorkspaceID;
  const otherWorkspace =
    grant && requestedWorkspaceID && !isWorkspaceGranted(grant, requestedWorkspaceID);
  const workspaceID =
    requestedWorkspaceID && publicID("ws").safeParse(requestedWorkspaceID).success
      ? tryResolveUUID(requestedWorkspaceID)
      : null;

  if (otherWorkspace) {
    throw new ORPCError("FORBIDDEN", {
      message: "The access token belongs to another workspace",
      data: { hints: ["Connect the MCP server again and select this workspace."] }
    });
  }

  if (!workspaceID) {
    throw new ORPCError("BAD_REQUEST", {
      message: "OAuth requests require a valid x-workspace-id header",
      data: {
        hints: ["List your workspaces and send the selected workspace ID in x-workspace-id."]
      }
    });
  }

  return workspaceID;
};
const resolveUserAuthorization = async (input: UserAuthorizationInput): Promise<SessionData> => {
  const userID = toUUID(input.userID);
  const [user] = await db.select().from(users).where(eq(users.id, userID));

  if (!user || user.deletingAt) throw new ORPCError("UNAUTHORIZED");

  const oauthDetails = {
    clientID: input.oauth?.clientID ?? CLI_CLIENT_ID,
    clientName: input.oauth?.clientName,
    ...(input.oauth?.clientID !== CLI_CLIENT_ID && {
      scopes: input.oauth?.scopes,
      workspaces: input.oauth?.workspaces
    })
  };
  const basicSessionData = (): SessionData => ({
    id: `${input.type}:user:${userID}:no-workspace`,
    type: input.type,
    subscriptionPlan: "free",
    workspaceID: "",
    [input.type]: {
      ...(input.type === "oauth" && oauthDetails),
      userID: toUserID(userID),
      memberID: "",
      roleID: "",
      permissions: [],
      admin: false
    }
  });

  if (input.requireWorkspace === false) return basicSessionData();

  const requestedWorkspaceID = input.headers.get("x-workspace-id");
  const workspaceID =
    input.type === "oauth"
      ? resolveOAuthWorkspaceID(requestedWorkspaceID, input.oauth?.workspaces)
      : tryResolveUUID(requestedWorkspaceID) || user.currentWorkspaceID || null;

  if (!workspaceID) throw new ORPCError("UNAUTHORIZED");

  const cacheKey = getUserSessionCacheKey(userID, workspaceID);
  const cached = input.type === "session" ? await redis.get(cacheKey) : null;

  if (cached) {
    const cachedData = parseSessionData(cached);

    if (cachedData) return cachedData;

    await redis.del(cacheKey);
  }

  const [row] = await db
    .select({
      workspaceID: workspaces.id,
      subscriptionPlan: workspaces.subscriptionPlan,
      customerID: workspaces.customerID,
      memberID: memberships.id,
      roleID: roles.id,
      permissions: roles.permissions,
      baseRole: roles.baseRole,
      kind: memberships.kind,
      lastActiveAt: memberships.lastActiveAt,
      deactivatedAt: memberships.deactivatedAt
    })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceID))
    .innerJoin(roles, eq(roles.id, memberships.roleID))
    .where(
      and(
        eq(memberships.userID, userID),
        eq(memberships.workspaceID, workspaceID),
        isNull(workspaces.deletingAt)
      )
    );

  if (!row) throw new ORPCError("UNAUTHORIZED");

  const guest = row.kind === "guest";
  const activityStale =
    !row.lastActiveAt || Date.now() - row.lastActiveAt.getTime() > GUEST_ACTIVITY_INTERVAL;

  // Reactivation sets the time for deactivated guests.
  const recordsActivity =
    guest &&
    !row.deactivatedAt &&
    activityStale &&
    !input.passive &&
    getEffectivePlan(row.subscriptionPlan) === "pro";

  if (recordsActivity) {
    await db
      .update(memberships)
      .set({ lastActiveAt: new Date() })
      .where(eq(memberships.id, row.memberID));
  }

  const data: SessionData = {
    id:
      input.type === "session"
        ? cacheKey
        : `oauth:${oauthDetails.clientID}:${userID}:${workspaceID}`,
    type: input.type,
    subscriptionPlan: row.subscriptionPlan,
    customerID: row.customerID || undefined,
    workspaceID: toWorkspaceID(row.workspaceID),
    [input.type]: {
      ...(input.type === "oauth" && oauthDetails),
      userID: toUserID(userID),
      memberID: toMembershipID(row.memberID),
      roleID: toRoleID(row.roleID),
      permissions: guest ? [] : row.permissions,
      admin: !guest && row.baseRole === "admin",
      ...(guest && { guest: true }),
      ...(row.deactivatedAt && { deactivated: true })
    }
  };

  // Not when a passive check skipped a guest's stale activity, so their next request records it.
  const skipsActivity = input.passive && guest && activityStale;

  if (input.type === "session" && !row.deactivatedAt && !skipsActivity) {
    await redis.set(cacheKey, JSON.stringify(data), { EX: SESSION_TTL });
  }

  return data;
};
export { resolveUserAuthorization };
