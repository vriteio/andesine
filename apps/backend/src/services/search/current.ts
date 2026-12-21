import { loadAccessibleContentPaths } from "#backend/lib/content";
import { type SearchInput, type SearchResult } from "@andesine/server/search";
import { withAuthorization } from "#backend/lib/policy";
import {
  createDocumentAuthorizer,
  createGuestDocumentMapper,
  getSearchCollectionIDs
} from "#backend/lib/search/current-scope";
import { search } from "#backend/lib/search/retrieval";
import { toCollectionID } from "@andesine/contracts/primitives";

const searchCurrent = withAuthorization<SearchInput, undefined, SearchResult>(
  {
    permissions: { session: true, key: ["read:entries", "read:collections"] },
    tree: true
  },
  async ({ authorization, database, input, workspaceID, auth }) => {
    const paths = await loadAccessibleContentPaths(database, auth);
    const scopeID = paths.resolveCollection(input, false);
    const collectionID = scopeID ? toCollectionID(scopeID) : undefined;

    if (scopeID !== undefined) authorization.assertCollectionAction(scopeID, "collection:read");

    return search({
      ...input,
      collectionID,
      authorizeDocuments: createDocumentAuthorizer(authorization, database, workspaceID),
      mapDocument: authorization.guest ? createGuestDocumentMapper(paths) : undefined,
      scope: "current",
      workspaceID: auth.workspaceID,
      allowedCollectionIDs: getSearchCollectionIDs(authorization, scopeID)
    });
  }
);

export { searchCurrent };
