import {
  ASSISTANT_USER_ID,
  collections,
  memberships,
  roles,
  users,
  workspaces
} from "@andesine/server/database";
import { type Permission } from "@andesine/contracts/entities";
import { rankBetweenNeighbors, toUUID, toWorkspaceID } from "@andesine/contracts/primitives";
import { db } from "#backend/lib/adapters";
import { createInitialPublishingChannel } from "#backend/lib/publishing";
import { PUBLISHED_CHANNEL_CODE } from "@andesine/contracts/publishing";
import { HIDDEN_COLLECTION_NAMES, ROOT_COLLECTION_NAME } from "@andesine/contracts/content";
import { HIDDEN_COLLECTION_RANKS } from "#backend/lib/content";
import { count, eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { capture } from "#backend/lib/analytics";
import { config } from "#backend/lib/config";

const DEFAULT_ROLES: Array<{
  name: string;
  permissions: Permission[];
  baseRole?: "admin" | "viewer";
}> = [
  { name: "Admin", permissions: [], baseRole: "admin" },
  { name: "Developer", permissions: ["content", "sharing", "publishing", "api_keys"] },
  { name: "Editor", permissions: ["content", "sharing", "publishing"] },
  { name: "Commenter", permissions: ["comments"] },
  { name: "Viewer", permissions: [], baseRole: "viewer" }
];

const createWorkspace = async (input: { name: string; userID: string }) => {
  const userID = toUUID(input.userID);

  const workspace = await db.transaction(async (tx) => {
    const [{ value: membershipCount }] = await tx
      .select({ value: count() })
      .from(memberships)
      .where(eq(memberships.userID, userID));
    // The welcome page adds content to the user's first workspace (every workspace outside production).
    const onboardingPending = membershipCount === 0 || config.NODE_ENV !== "production";
    const [workspace] = await tx
      .insert(workspaces)
      .values({ name: input.name, onboardingPending })
      .returning();

    const createdRoles = await tx
      .insert(roles)
      .values(
        DEFAULT_ROLES.map((role) => ({
          workspaceID: workspace.id,
          name: role.name,
          permissions: role.permissions,
          baseRole: role.baseRole
        }))
      )
      .returning();
    const adminRole = createdRoles.find((role) => role.baseRole === "admin");
    const viewerRole = createdRoles.find((role) => role.baseRole === "viewer");

    if (!adminRole || !viewerRole) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Base roles not found for workspace"
      });
    }

    const [root] = await tx
      .insert(collections)
      .values({
        workspaceID: workspace.id,
        parentID: null,
        name: ROOT_COLLECTION_NAME,
        rank: rankBetweenNeighbors()
      })
      .returning({ id: collections.id });

    await tx.insert(collections).values(
      HIDDEN_COLLECTION_NAMES.map((name, index) => {
        return {
          workspaceID: workspace.id,
          parentID: root.id,
          name,
          rank: HIDDEN_COLLECTION_RANKS[index]
        };
      })
    );
    await createInitialPublishingChannel(tx, {
      workspaceID: workspace.id,
      code: PUBLISHED_CHANNEL_CODE,
      name: "Published",
      builtIn: true,
      creatorID: userID
    });
    await tx.insert(memberships).values([
      { userID, workspaceID: workspace.id, roleID: adminRole.id },
      {
        userID: ASSISTANT_USER_ID,
        workspaceID: workspace.id,
        roleID: viewerRole.id,
        kind: "assistant"
      }
    ]);
    await tx
      .update(users)
      .set({ currentWorkspaceID: workspace.id, updatedAt: new Date() })
      .where(eq(users.id, userID));

    return {
      id: toWorkspaceID(workspace.id),
      name: workspace.name,
      onboardingPending: workspace.onboardingPending
    };
  });

  capture("workspace_created", {
    userID: input.userID,
    workspaceID: workspace.id,
    properties: { onboarding_pending: workspace.onboardingPending }
  });

  return workspace;
};

export { createWorkspace };
