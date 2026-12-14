import { memberships, users } from "@andesine/server/database";
import { toMembershipID, toUUID } from "@andesine/contracts/primitives";
import { and, eq, isNull } from "drizzle-orm";
import { type CommentEntryTarget, resolveCommentEntry } from "#backend/lib/comments";
import { filterEntryReaders } from "#backend/lib/notifications";
import { withAuthorization } from "#backend/lib/policy";

interface Person {
  id: string;
  name: string;
  image: string | null;
  guest: boolean;
}

/** People who can be mentioned in the entry: active members and guests who can read it. */
const listPeople = withAuthorization<{ entryID: string }, CommentEntryTarget, { data: Person[] }>(
  {
    actions: ({ resolved }) => ({
      entries: [{ action: "entry:read", collectionID: resolved.collectionID }]
    }),
    resolve: ({ database, input, workspaceID }) => {
      return resolveCommentEntry(database, workspaceID, input.entryID);
    }
  },
  async ({ database, input, workspaceID }) => {
    const rows = await database
      .select({ id: memberships.id, name: users.name, image: users.image, kind: memberships.kind })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userID))
      .where(and(eq(memberships.workspaceID, workspaceID), isNull(memberships.deactivatedAt)));
    const readerIDs = new Set(
      await filterEntryReaders(
        workspaceID,
        toUUID(input.entryID),
        rows.map(({ id }) => id)
      )
    );

    return {
      data: rows
        .filter(({ id }) => readerIDs.has(id))
        .map(({ kind, ...row }) => ({
          ...row,
          id: toMembershipID(row.id),
          guest: kind === "guest"
        }))
    };
  }
);

export { listPeople };
