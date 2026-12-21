import { entries, type DatabaseTransaction as Database } from "@andesine/server/database";
import { type SearchDocument } from "@andesine/server/search";
import { type ContentPaths } from "#backend/lib/content";
import type { AuthorizedCollectionTree } from "#backend/lib/policy";
import { toCollectionID, toEntryID, toUUID } from "@andesine/contracts/primitives";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { SearchDocumentAuthorizer } from "./retrieval";

/** Collections for the query's own filter, so results fill the limit; hidden ones only inside a built-in. */
const getSearchCollectionIDs = (
  authorization: AuthorizedCollectionTree,
  scopeID?: string | null
): string[] => {
  const scope = scopeID ? toCollectionID(scopeID) : undefined;
  const includeHidden = authorization.collections.some(({ id, hidden }) => {
    return id === scope && hidden;
  });

  return authorization.collections.flatMap(({ id, hidden }) => {
    return includeHidden || !hidden ? [id] : [];
  });
};
const createDocumentAuthorizer = (
  authorization: AuthorizedCollectionTree,
  database: Database,
  workspaceID: string
): SearchDocumentAuthorizer => {
  return async (documents: SearchDocument[]): Promise<Set<string>> => {
    if (documents.length === 0) return new Set();

    const rows = await database
      .select({ collectionID: entries.collectionID, entryID: entries.id })
      .from(entries)
      .where(
        and(
          eq(entries.workspaceID, workspaceID),
          inArray(
            entries.id,
            documents.map(({ entryID }) => toUUID(entryID))
          ),
          isNull(entries.deletedAt)
        )
      );
    const allowedEntryIDs = new Set(
      rows
        .filter(({ collectionID }) => authorization.canEntry(collectionID, "entry:read"))
        .map(({ entryID }) => toEntryID(entryID))
    );

    return new Set(
      documents.filter(({ entryID }) => allowedEntryIDs.has(entryID)).map(({ id }) => id)
    );
  };
};

/** Rewrites the indexed paths, which have every collection name, into a guest's own paths. */
const createGuestDocumentMapper = (paths: ContentPaths) => {
  return (document: SearchDocument): SearchDocument => {
    if (document.collectionPath.length === 0) return document;

    const depth = document.collectionPath.length;
    const collectionUUID = toUUID(document.collectionID);
    const collectionPath = paths.collectionPath(collectionUUID);
    const collectionSlugPath = paths.collectionSlugPath(collectionUUID);
    const withPrefix = (prefix: string, path: string) => {
      const rest = path.split("/").filter(Boolean).slice(depth);

      return `${prefix.replace(/\/$/, "")}/${rest.join("/")}`;
    };

    return {
      ...document,
      path: withPrefix(collectionPath, document.path),
      slugPath: withPrefix(collectionSlugPath, document.slugPath),
      collectionPath: collectionPath.split("/").filter(Boolean)
    };
  };
};

export { createDocumentAuthorizer, createGuestDocumentMapper, getSearchCollectionIDs };
