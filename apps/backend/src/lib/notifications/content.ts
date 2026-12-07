import { type ContentNode, getMentionIDs, getPeopleValues } from "@andesine/document";
import { notify } from "./create";
import { toMembershipUUIDs } from "./readers";

/** All IDs are UUIDs. */
interface ContentNotificationInput {
  workspaceID: string;
  entryID: string;
  actorID: string | null;
  /** People who edited since the last save; they see the change live. */
  contributorIDs?: string[];
  previous: ContentNode | null;
  document: ContentNode;
}

/** Notifies new mentions in the content and people newly added to people properties. */
const notifyContentChange = async (input: ContentNotificationInput): Promise<void> => {
  const base = { workspaceID: input.workspaceID, entryID: input.entryID, actorID: input.actorID };
  const contributorIDs = new Set(input.contributorIDs);
  const previousMentionIDs = new Set(input.previous ? getMentionIDs(input.previous) : []);
  const toRecipientIDs = (ids: string[]) => {
    return toMembershipUUIDs(ids).filter((id) => !contributorIDs.has(id));
  };
  const previousPeople = new Map(
    (input.previous ? getPeopleValues(input.previous) : []).map(({ id, ids }) => {
      return [id, new Set(ids)];
    })
  );

  await notify({
    ...base,
    kind: "mention",
    recipientIDs: toRecipientIDs(
      getMentionIDs(input.document).filter((id) => !previousMentionIDs.has(id))
    )
  });

  for (const { id, label, ids } of getPeopleValues(input.document)) {
    const added = ids.filter((memberID) => !previousPeople.get(id)?.has(memberID));

    await notify({
      ...base,
      kind: "assigned",
      property: label,
      recipientIDs: toRecipientIDs(added)
    });
  }
};

export { notifyContentChange };
