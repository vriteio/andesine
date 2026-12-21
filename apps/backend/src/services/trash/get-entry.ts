import { loadTrash, readStoredContent, type TrashItem } from "#backend/lib/content";
import { withAuthorization } from "#backend/lib/policy";
import { contents, entries } from "@andesine/server/database";
import { toEntryID, toUUID } from "@andesine/contracts/primitives";
import { type ContentNode } from "@andesine/document";
import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";

interface GetTrashEntryInput {
  id: string;
}
interface TrashEntry {
  id: string;
  name: string;
  path: string;
  deletedAt: string;
  content: ContentNode;
}

/** A deleted entry's content, read-only. */
const getTrashEntry = withAuthorization<GetTrashEntryInput, TrashItem, TrashEntry>(
  {
    actions: ({ resolved }) => {
      return { entries: [{ action: "entry:read", collectionID: resolved.containerID }] };
    },
    includeDeleted: true,
    resolve: async ({ database, input, workspaceID }) => {
      // shortcut: loads the whole trash for one item's path; bounded by the 30-day purge.
      const item = (await loadTrash(database, workspaceID)).get(toUUID(input.id));

      if (item?.kind !== "entry") throw new ORPCError("NOT_FOUND");

      return item;
    },
    transaction: "atomic"
  },
  async ({ database, resolved, workspaceID }) => {
    const [row] = await database
      .select({ state: contents.state, document: contents.document })
      .from(contents)
      .innerJoin(entries, eq(entries.id, contents.entryID))
      .where(and(eq(entries.workspaceID, workspaceID), eq(entries.id, resolved.id)));

    if (!row) throw new ORPCError("NOT_FOUND");

    return {
      id: toEntryID(resolved.id),
      name: resolved.name,
      path: resolved.path,
      deletedAt: resolved.deletedAt.toISOString(),
      content: readStoredContent(row.state, row.document)
    };
  }
);

export { getTrashEntry };
