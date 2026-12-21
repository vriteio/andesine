import { memberships } from "@andesine/server/database";
import { toEntryID, toUserID, toUUID, toWorkspaceID } from "@andesine/contracts/primitives";
import { and, eq, inArray } from "drizzle-orm";
import { db, incrementWithExpiry, redis } from "#backend/lib/adapters";
import { analyticsEnabled, capture } from "#backend/lib/analytics";
import { getEntryBuiltIn } from "#backend/lib/content";

interface TrackEntryEditedInput {
  entryID: string;
  workspaceID: string;
  /** Public contributor IDs of the save; only members (`ms_…`) are tracked. */
  contributorIDs: string[];
}

const DAY_SECONDS = 24 * 60 * 60;

/** Sends `entry_edited` (and `agent_notes_edited` in `.Agent`) once a day for each person who edits an entry. */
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

  const agentNotes = (await getEntryBuiltIn(db, workspaceID, entryID)) === ".Agent";

  // Memberships without a user, e.g. the assistant's, send nothing.
  for (const { userID } of members) {
    if (!userID) continue;

    const event = {
      userID: toUserID(userID),
      workspaceID: toWorkspaceID(workspaceID),
      properties: { entry_id: toEntryID(entryID) }
    };

    capture("entry_edited", event);
    if (agentNotes) capture("agent_notes_edited", event);
  }
};

export { trackEntryEdited };
