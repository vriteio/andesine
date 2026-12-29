import { redis } from "#backend/lib/adapters/redis";
import { isWriteOperation, type SessionData } from "#backend/lib/policy";
import type { AuthorizationRequirements } from "@andesine/contracts/permissions";
import { ORPCError } from "@orpc/server";
import { isMultiWorkspaceGrant } from "./workspace-grant";

const CHANGES_ALLOWED_SECONDS = 24 * 60 * 60;

const getChangeableWorkspaceKey = (userID: string, clientID: string): string => {
  return `oauth-changeable-workspace:${userID}:${clientID}`;
};
const allowWorkspaceChanges = async (
  userID: string,
  clientID: string,
  workspaceID: string
): Promise<void> => {
  await redis.set(getChangeableWorkspaceKey(userID, clientID), workspaceID, {
    EX: CHANGES_ALLOWED_SECONDS
  });
};
/** Apps with several workspaces change only the one that the person allowed last. */
const assertWorkspaceChanges = async (
  { oauth, workspaceID }: SessionData,
  required?: AuthorizationRequirements
): Promise<void> => {
  const needsPermission =
    oauth?.workspaces && isMultiWorkspaceGrant(oauth.workspaces) && isWriteOperation(required);

  if (!needsPermission) return;

  const changeableID = await redis.get(getChangeableWorkspaceKey(oauth.userID, oauth.clientID));

  if (changeableID === workspaceID) return;

  throw new ORPCError("FORBIDDEN", {
    message: "The person must allow changes in this workspace first",
    data: { hints: ["Nothing was changed. Call allow_changes for this workspace, then try again."] }
  });
};

export { allowWorkspaceChanges, assertWorkspaceChanges, getChangeableWorkspaceKey };
