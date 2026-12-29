import { memberships, workspaces } from "@andesine/server/database";
import { db } from "#backend/lib/adapters/postgres";
import { redis } from "#backend/lib/adapters/redis";
import { getConsentWorkspaceKey } from "#backend/lib/auth/consent-workspace";
import type { WorkspaceGrant } from "#backend/lib/auth/workspace-grant";
import { toUUID } from "@andesine/contracts/primitives";
import { APIError } from "better-auth/api";
import { and, eq, inArray, isNull } from "drizzle-orm";

interface SelectConsentWorkspaceInput {
  sessionID: string;
  userID: string;
  grant: WorkspaceGrant;
}

const CONSENT_WORKSPACE_SECONDS = 10 * 60;

const selectConsentWorkspace = async (input: SelectConsentWorkspaceInput): Promise<void> => {
  const workspaceIDs = input.grant === "all" ? [] : input.grant.map((id) => toUUID(id));
  const joinedWorkspaces = await db
    .select({ id: workspaces.id })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceID))
    .where(
      and(
        inArray(memberships.workspaceID, workspaceIDs),
        eq(memberships.userID, toUUID(input.userID)),
        isNull(workspaces.deletingAt)
      )
    );

  if (joinedWorkspaces.length !== workspaceIDs.length) {
    throw new APIError("FORBIDDEN", {
      error: "access_denied",
      error_description: "You aren't a member of each workspace."
    });
  }

  await redis.set(getConsentWorkspaceKey(input.sessionID), String(input.grant), {
    EX: CONSENT_WORKSPACE_SECONDS
  });
};

export { selectConsentWorkspace };
