import { memberships } from "@andesine/server/database";
import { toEntryID, toUserID, toUUID, toWorkspaceID } from "@andesine/contracts/primitives";
import { and, eq, inArray } from "drizzle-orm";
import { db, incrementWithExpiry, redis } from "#backend/lib/adapters";
import { analyticsEnabled, capture } from "#backend/lib/analytics";

interface TrackEntryEditedInput {
  entryID: string;
  workspaceID: string;
  /** Public contributor IDs of the save; only members (`ms_…`) are tracked. */
  contributorIDs: string[];
}

const DAY_SECONDS = 24 * 60 * 60;

/** Sends `entry_edited` once a day for each member who edits an entry. */
const trackEntryEdited = async (input: TrackEntryEditedInput): Promise<void> => {
  const { entryID, workspaceID, contributorIDs } = input;
  const day = new Date().toISOString().slice(0, 10);
  const memberIDs: string[] = [];

  if (!analyticsEnabled) return;

  for (const contributorID of contributorIDs.filter((id) => id.startsWith("ms_"))) {
    const key = `analytics:entry-edited:${entryID}:${contributorID}:${day}`;
    const { count } = await incrementWithExpiry(redis, key, DAY_SECONDS);

    if (count === 1) memberIDs.push(toUUID(contributorID));
  }

  if (memberIDs.length === 0) return;

  const members = await db
    .select({ userID: memberships.userID })
    .from(memberships)
    .where(and(eq(memberships.workspaceID, workspaceID), inArray(memberships.id, memberIDs)));

  for (const { userID } of members) {
    if (!userID) continue;

    capture("entry_edited", {
      userID: toUserID(userID),
      workspaceID: toWorkspaceID(workspaceID),
      properties: { entry_id: toEntryID(entryID) }
    });
  }
};

export { trackEntryEdited };
