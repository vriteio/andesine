import {
  collectionGroupRoles,
  collectionMemberRoles,
  collections,
  memberships
} from "@andesine/server/database";
import { createStructureWebhookRecorder } from "@andesine/server/webhooks/recording";
import { webhookRetentionPolicy } from "#backend/lib/webhooks/policy";
import { toUserID, toUUID } from "@andesine/contracts/primitives";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { withAuthorization } from "#backend/lib/policy";
import { loadGroupUserIDs } from "#backend/lib/grants";

interface SetCollectionRestrictedInput {
  id: string;
  restricted: boolean;
}

const setCollectionRestricted = withAuthorization<
  SetCollectionRestrictedInput,
  undefined,
  { affectedUserIDs: string[] }
>(
  {
    actions: ({ input }) => ({
      collections: [{ action: "collection:set-restricted", collectionID: input.id }]
    }),
    plan: (input) => (input.restricted ? "pro" : undefined),
    transaction: "locked-workspace"
  },
  async ({ database, input, workspaceID }) => {
    const [collection] = await database
      .select({ restricted: collections.restricted })
      .from(collections)
      .where(
        and(
          eq(collections.id, toUUID(input.id)),
          eq(collections.workspaceID, workspaceID),
          isNull(collections.deletedAt),
          sql`${collections.parentID} is not null`
        )
      );

    if (!collection) throw new ORPCError("NOT_FOUND");
    if (collection.restricted === input.restricted) return { affectedUserIDs: [] };

    const webhooks = await createStructureWebhookRecorder({
      retentionPolicy: webhookRetentionPolicy,
      database,
      workspaceID,
      collectionIDs: [input.id]
    });
    const updated = await database
      .update(collections)
      .set({ restricted: input.restricted, updatedAt: new Date() })
      .where(
        and(
          eq(collections.id, toUUID(input.id)),
          eq(collections.workspaceID, workspaceID),
          isNull(collections.deletedAt),
          sql`${collections.parentID} is not null`
        )
      )
      .returning({ id: collections.id });

    if (updated.length !== 1) throw new ORPCError("NOT_FOUND");

    // Member grants need a restricted collection; restricting drops group grants.
    const collectionID = toUUID(input.id);
    const memberIDs = database
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.workspaceID, workspaceID), eq(memberships.kind, "member")));

    const removedMembers = await database
      .delete(collectionMemberRoles)
      .where(
        and(
          eq(collectionMemberRoles.workspaceID, workspaceID),
          eq(collectionMemberRoles.collectionID, collectionID),
          inArray(collectionMemberRoles.membershipID, memberIDs)
        )
      )
      .returning({ membershipID: collectionMemberRoles.membershipID });
    const removedGroups = input.restricted
      ? await database
          .delete(collectionGroupRoles)
          .where(
            and(
              eq(collectionGroupRoles.workspaceID, workspaceID),
              eq(collectionGroupRoles.collectionID, collectionID)
            )
          )
          .returning({ groupID: collectionGroupRoles.groupID })
      : [];
    const membershipIDs = removedMembers.map(({ membershipID }) => membershipID);
    const memberUsers =
      membershipIDs.length > 0
        ? await database
            .select({ userID: memberships.userID })
            .from(memberships)
            .where(inArray(memberships.id, membershipIDs))
        : [];
    const groupUserIDs = await loadGroupUserIDs(
      database,
      workspaceID,
      removedGroups.map(({ groupID }) => groupID)
    );

    await webhooks.record();

    return {
      affectedUserIDs: [
        ...new Set([...memberUsers.map(({ userID }) => toUserID(userID)), ...groupUserIDs])
      ]
    };
  }
);

export { setCollectionRestricted };
