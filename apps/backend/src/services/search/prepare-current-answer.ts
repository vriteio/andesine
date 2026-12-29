import { loadAccessibleContentPaths } from "#backend/lib/content";
import { type AskInput, type AskSource } from "@andesine/server/search";
import { getUserAuthorization, withAuthorization } from "#backend/lib/policy";
import {
  createDocumentAuthorizer,
  createGuestDocumentMapper,
  getSearchCollectionIDs
} from "#backend/lib/search/current-scope";
import { prepareAnswer, type PreparedAnswer } from "#backend/lib/search/answers";
import { toCollectionID } from "@andesine/contracts/primitives";

const prepareCurrentAnswer = withAuthorization<AskInput, undefined, PreparedAnswer<AskSource>>(
  {
    permissions: { session: true, key: ["ai-answers", "read:entries", "read:collections"] },
    tree: true
  },
  async ({ authorization, database, input, workspaceID, auth }) => {
    const paths = await loadAccessibleContentPaths(database, auth);
    const scopeID = paths.resolveCollection(input, false);
    const collectionID = scopeID ? toCollectionID(scopeID) : undefined;

    if (scopeID !== undefined) authorization.assertCollectionAction(scopeID, "collection:read");

    return prepareAnswer({
      ...input,
      collectionID,
      authorizeDocuments: createDocumentAuthorizer(authorization, database, workspaceID),
      mapDocument: authorization.guest ? createGuestDocumentMapper(paths) : undefined,
      query: input.question,
      userID: getUserAuthorization(auth)?.userID || undefined,
      scope: "current",
      workspaceID: auth.workspaceID,
      allowedCollectionIDs: getSearchCollectionIDs(authorization, scopeID)
    });
  }
);

export { prepareCurrentAnswer };
