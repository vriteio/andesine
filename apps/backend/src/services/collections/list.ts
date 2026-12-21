import { loadAccessibleContentPaths, type ContentPaths } from "#backend/lib/content";
import { type CollectionSelector } from "@andesine/contracts/content";
import { toCollectionID, toUUID } from "@andesine/contracts/primitives";
import { DEFAULT_PAGE_SIZE } from "@andesine/contracts/limits";
import { type Collection } from "@andesine/contracts/entities";
import { ORPCError } from "@orpc/server";
import { withAuthorization } from "#backend/lib/policy";

interface ListCollectionsInput extends CollectionSelector {
  cursor?: string;
  limit?: number;
  includeHidden?: boolean;
}

const listCollections = withAuthorization<
  ListCollectionsInput,
  {
    paths: ContentPaths;
    scopeID: string | null | undefined;
  },
  { collections: Array<Collection & { path: string; slugPath: string }>; nextCursor: string | null }
>(
  {
    actions: ({ resolved }) => ({
      collections: [{ action: "collection:read", collectionID: resolved.scopeID }]
    }),
    resolve: async ({ auth, database, input }) => {
      const paths = await loadAccessibleContentPaths(database, auth);
      return { paths, scopeID: paths.resolveCollection(input, false) };
    },
    transaction: "atomic",
    tree: true
  },
  async ({ authorization, input, resolved }) => {
    const limit = input.limit ?? DEFAULT_PAGE_SIZE;
    const parentID = resolved.scopeID ? toCollectionID(resolved.scopeID) : authorization.rootID;
    const collectionsByID = new Map(
      authorization.collections.map((collection) => [collection.id, collection])
    );
    const parent = collectionsByID.get(parentID);
    const siblings = (parent?.descendants || []).flatMap((collectionID) => {
      const collection = collectionsByID.get(collectionID);
      const included = collection && (!collection.hidden || parent?.hidden || input.includeHidden);

      return included ? [collection] : [];
    });
    let startIndex = 0;

    if (input.cursor) {
      const cursorIndex = siblings.findIndex((collection) => collection.id === input.cursor);

      if (cursorIndex === -1) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Cursor collection not found",
          data: {
            hints: [
              "Start a new listing without cursor and use pagination.nextCursor from that response. Keep the same filters while paging."
            ]
          }
        });
      }

      startIndex = cursorIndex + 1;
    }

    const rows = siblings.slice(startIndex, startIndex + limit + 1);
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;

    return {
      collections: pageRows.map((row) => ({
        ...row,
        path: resolved.paths.collectionPath(toUUID(row.id)),
        slugPath: resolved.paths.collectionSlugPath(toUUID(row.id))
      })),
      nextCursor: hasMore ? pageRows[pageRows.length - 1].id : null
    };
  }
);

export { listCollections };
