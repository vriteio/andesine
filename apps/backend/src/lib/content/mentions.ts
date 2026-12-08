import { type DatabaseClient, memberships, users } from "@andesine/server/database";
import { toMembershipID } from "@andesine/contracts/primitives";
import { getMentionIDs, getPeopleValues, type ContentNode } from "@andesine/document";
import { and, eq, inArray } from "drizzle-orm";
import { toMembershipUUIDs } from "#backend/lib/notifications/readers";

const getMemberIDs = (document: ContentNode): string[] => {
  return [...getMentionIDs(document), ...getPeopleValues(document).flatMap(({ ids }) => ids)];
};
const resolvePeopleValue = (value: unknown, names: Map<string, string>): string | string[] => {
  const resolved = [value].flat().flatMap((id) => names.get(String(id)) || []);

  return Array.isArray(value) ? resolved : resolved[0] || "";
};
/** Names of the members (short IDs or UUIDs), by membership ID. */
const loadMemberNames = async (
  database: DatabaseClient,
  workspaceID: string,
  memberIDs: string[]
): Promise<Map<string, string>> => {
  const ids = toMembershipUUIDs(memberIDs);

  if (!ids.length) return new Map();

  const rows = await database
    .select({ id: memberships.id, name: users.name })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userID))
    .where(and(eq(memberships.workspaceID, workspaceID), inArray(memberships.id, ids)));

  return new Map(rows.map((row) => [toMembershipID(row.id), row.name]));
};
/** Names of the members mentioned or set in people properties, by membership ID. */
const loadMentionNames = (
  database: DatabaseClient,
  workspaceID: string,
  documents: ContentNode[]
): Promise<Map<string, string>> => {
  return loadMemberNames(database, workspaceID, documents.flatMap(getMemberIDs));
};
/** Mentions and people values become member names; removed members are dropped. */
const resolvePublishedMentions = (node: ContentNode, names: Map<string, string>): ContentNode => {
  const content = node.content?.flatMap((child): ContentNode[] => {
    if (child.type === "property" && child.attrs?.type === "people") {
      return [
        { ...child, attrs: { ...child.attrs, value: resolvePeopleValue(child.attrs.value, names) } }
      ];
    }

    if (child.type !== "mention") return [resolvePublishedMentions(child, names)];

    const name = names.get(String(child.attrs?.id));

    return name ? [{ type: "text", text: name }] : [];
  });

  return { ...node, ...(content && { content }) };
};

export { getMemberIDs, loadMemberNames, loadMentionNames, resolvePublishedMentions };
