import { commentThreadMutes, memberships, notifications } from "@andesine/server/database";
import { type NotificationKind } from "@andesine/contracts/entities";
import { toMembershipID, toUUID, toWorkspaceID } from "@andesine/contracts/primitives";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { emitNotificationEvent } from "#backend/events";
import { db } from "#backend/lib/adapters";
import { getEntryBuiltIn } from "#backend/lib/content";
import { loadNotifications } from "./load";
import { filterEntryReaders } from "./readers";

/** All IDs are UUIDs. */
interface NotifyInput {
  workspaceID: string;
  entryID: string;
  kind: NotificationKind;
  recipientIDs: Array<string | null>;
  actorID: string | null;
  visitorID?: string | null;
  threadID?: string;
  commentID?: string;
  property?: string;
}

// Caps access checks for content with many mentions.
const MAX_RECIPIENTS = 100;
const REPEAT_WINDOW_MS = 24 * 3600_000;
// Muting a thread keeps its mentions.
const MUTABLE_KINDS = new Set<NotificationKind>([
  "reply",
  "thread_resolved",
  "thread_reopened",
  "suggestion_applied",
  "suggestion_rejected"
]);

const filterMuted = async (input: NotifyInput, recipientIDs: string[]): Promise<string[]> => {
  const { threadID } = input;
  const isMutable = threadID !== undefined && MUTABLE_KINDS.has(input.kind);

  if (!isMutable || !recipientIDs.length) return recipientIDs;

  const muted = await db
    .select({ id: commentThreadMutes.membershipID })
    .from(commentThreadMutes)
    .where(
      and(
        eq(commentThreadMutes.threadID, threadID),
        inArray(commentThreadMutes.membershipID, recipientIDs)
      )
    );
  const mutedIDs = new Set(muted.map(({ id }) => id));

  return recipientIDs.filter((id) => !mutedIDs.has(id));
};
/**
 * Content mentions and assignments that a revert or an undo brings back aren't repeated; a comment's
 * are unique, so its edits don't repeat them.
 */
const filterRepeated = async (input: NotifyInput, recipientIDs: string[]): Promise<string[]> => {
  if (input.threadID || !recipientIDs.length) return recipientIDs;

  const repeated = await db
    .select({ id: notifications.recipientID })
    .from(notifications)
    .where(
      and(
        eq(notifications.entryID, input.entryID),
        eq(notifications.kind, input.kind),
        inArray(notifications.recipientID, recipientIDs),
        isNull(notifications.threadID),
        gt(notifications.createdAt, new Date(Date.now() - REPEAT_WINDOW_MS)),
        input.property ? eq(notifications.property, input.property) : undefined
      )
    );
  const repeatedIDs = new Set(repeated.map(({ id }) => id));

  return recipientIDs.filter((id) => !repeatedIDs.has(id));
};
/** Notifies readers of the entry but the actor; failures are logged, as the change is saved. */
const notify = async (input: NotifyInput): Promise<void> => {
  try {
    const candidates = [...new Set(input.recipientIDs)]
      .filter((id) => id !== null && id !== input.actorID)
      .slice(0, MAX_RECIPIENTS) as string[];

    if (!candidates.length) return;

    const isAgentNote =
      !input.threadID && (await getEntryBuiltIn(db, input.workspaceID, input.entryID)) === ".Agent";

    if (isAgentNote) return;

    const unmuted = await filterMuted(input, await filterRepeated(input, candidates));
    const recipientIDs = await filterEntryReaders(input.workspaceID, input.entryID, unmuted);

    if (!recipientIDs.length) return;

    const now = new Date();
    const emailsOff = await db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(inArray(memberships.id, recipientIDs), eq(memberships.notificationEmail, "off")));
    const emailsOffIDs = new Set(emailsOff.map(({ id }) => id));
    const inserted = await db
      .insert(notifications)
      .values(
        recipientIDs.map((recipientID) => ({
          workspaceID: input.workspaceID,
          recipientID,
          kind: input.kind,
          actorID: input.actorID,
          visitorID: input.visitorID ?? null,
          entryID: input.entryID,
          threadID: input.threadID ?? null,
          commentID: input.commentID ?? null,
          property: input.property ?? null,
          // Marked as sent, so the email loop doesn't scan them.
          emailedAt: emailsOffIDs.has(recipientID) ? now : null
        }))
      )
      .onConflictDoNothing()
      .returning({ id: notifications.id, recipientID: notifications.recipientID });
    const loaded = await loadNotifications(db, [
      inArray(
        notifications.id,
        inserted.map(({ id }) => id)
      )
    ]);
    const notificationsByID = new Map(
      loaded.map(({ notification }) => [toUUID(notification.id), notification])
    );

    for (const { id, recipientID } of inserted) {
      const data = notificationsByID.get(id);

      if (!data) continue;

      emitNotificationEvent(toWorkspaceID(input.workspaceID), {
        action: "notification:create",
        recipientID: toMembershipID(recipientID),
        data
      });
    }
  } catch (error) {
    console.error("Failed to create notifications", { kind: input.kind, error });
  }
};

export { notify };
