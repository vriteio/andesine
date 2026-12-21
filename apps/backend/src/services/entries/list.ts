import { loadAccessibleContentPaths, type ContentPaths } from "#backend/lib/content";
import { entries } from "@andesine/server/database";
import { type CollectionSelector } from "@andesine/contracts/content";
import { DEFAULT_PAGE_SIZE } from "@andesine/contracts/limits";
import { toCollectionID, toEntryID, toUUID } from "@andesine/contracts/primitives";
import { type Entry } from "@andesine/contracts/entities";
import { and, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { withAuthorization } from "#backend/lib/policy";

interface ListEntriesInput extends CollectionSelector {
  cursor?: string;
  limit?: number;
  includeHidden?: boolean;
}
interface ResolvedListEntries {
  scopeID: string | null | undefined;
  paths: ContentPaths;
  cursor?: { collectionID: string | null; rank: string };
}

const listEntries = withAuthorization<
  ListEntriesInput,
  ResolvedListEntries,
  { entries: Array<Entry & { path: string; slugPath: string }>; nextCursor: string | null }
>(
  {
    actions: ({ resolved }) => ({
      entries: [
        // Without a scope, the list has the readable entries; guests can't read the root's.
        ...(resolved.scopeID !== undefined
          ? [{ action: "entry:read" as const, collectionID: resolved.scopeID }]
          : []),
        ...(resolved.cursor
          ? [
              {
                action: "entry:read" as const,
                collectionID:
                  resolved.cursor.collectionID === resolved.paths.rootID
                    ? null
                    : resolved.cursor.collectionID
              }
            ]
          : [])
      ]
    }),
    resolve: async ({ auth, database, input, workspaceID }) => {
      const paths = await loadAccessibleContentPaths(database, auth);
      const scopeID = paths.resolveCollection(input, false);

      if (!input.cursor) return { paths, scopeID };

      const cursorID = toUUID(input.cursor);
      const collectionID = scopeID;
      const cursorFilters = [
        eq(entries.id, cursorID),
        eq(entries.workspaceID, workspaceID),
        isNull(entries.deletedAt)
      ];

      if (collectionID !== undefined)
        cursorFilters.push(
          collectionID
            ? eq(entries.collectionID, collectionID)
            : or(
                isNull(entries.collectionID),
                paths.rootID ? eq(entries.collectionID, paths.rootID) : undefined
              )!
        );

      const [cursor] = await database
        .select({ collectionID: entries.collectionID, rank: entries.rank })
        .from(entries)
        .where(and(...cursorFilters));

      if (!cursor) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Cursor entry not found",
          data: {
            hints: [
              "Start a new listing without cursor and use pagination.nextCursor from that response. Keep the same filters while paging."
            ]
          }
        });
      }

      return { cursor, paths, scopeID };
    },
    tree: true,
    transaction: "atomic"
  },
  async ({ authorization, database, input, resolved, workspaceID }) => {
    const limit = input.limit ?? DEFAULT_PAGE_SIZE;
    const collectionID = resolved.scopeID;
    const filters = [eq(entries.workspaceID, workspaceID), isNull(entries.deletedAt)];

    if (input.cursor && resolved.cursor) {
      const cursorID = toUUID(input.cursor);

      filters.push(
        or(
          lt(entries.rank, resolved.cursor.rank),
          and(eq(entries.rank, resolved.cursor.rank), lt(entries.id, cursorID))
        )!
      );
    }
    if (collectionID !== undefined) {
      filters.push(
        collectionID
          ? eq(entries.collectionID, collectionID)
          : or(
              isNull(entries.collectionID),
              resolved.paths.rootID ? eq(entries.collectionID, resolved.paths.rootID) : undefined
            )!
      );
    } else {
      // A guest's root holds only their collections, not its entries.
      const readableCollectionIDs = authorization.collections
        .filter(({ id, hidden }) => {
          return authorization.canEntry(id, "entry:read") && (!hidden || input.includeHidden);
        })
        .map(({ id }) => toUUID(id));
      const rootEntries = authorization.canEntry(null, "entry:read")
        ? isNull(entries.collectionID)
        : undefined;

      filters.push(
        readableCollectionIDs.length > 0
          ? or(rootEntries, inArray(entries.collectionID, readableCollectionIDs))!
          : (rootEntries ?? sql`false`)
      );
    }

    const rows = await database
      .select()
      .from(entries)
      .where(and(...filters))
      .orderBy(desc(entries.rank), desc(entries.id))
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;

    return {
      entries: pageRows.map((entry) => ({
        id: toEntryID(entry.id),
        name: entry.name,
        path: resolved.paths.entryPath(entry.collectionID, entry.name),
        slugPath: resolved.paths.entrySlugPath(entry.collectionID, entry.name, entry.id),
        order: entry.rank,
        collectionID: entry.collectionID ? toCollectionID(entry.collectionID) : undefined
      })),
      nextCursor: hasMore ? toEntryID(pageRows[pageRows.length - 1].id) : null
    };
  }
);

export { listEntries };
