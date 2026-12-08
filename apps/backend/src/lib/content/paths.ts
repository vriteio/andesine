import { createContentPaths, loadCurrentContentPaths } from "@andesine/server/content";
import { type DatabaseClient } from "@andesine/server/database";
import { toUUID } from "@andesine/contracts/primitives";
import {
  isGuestAuthorization,
  loadAuthorizedCollectionTree,
  type AuthorizedCollectionTree,
  type SessionData
} from "#backend/lib/policy";

/** Guests' collections by UUID, with parents that leave out hidden ancestors. */
const getGuestParentIDs = (tree: AuthorizedCollectionTree) => {
  return new Map(
    tree.collections.map((collection) => {
      const parentID = collection.ancestors[collection.ancestors.length - 1];

      return [toUUID(collection.id), parentID ? toUUID(parentID) : null];
    })
  );
};
const createGuestContentPaths = (tree: AuthorizedCollectionTree) => {
  const names = new Map(tree.collections.map(({ id, name }) => [toUUID(id), name]));
  const rows = [...getGuestParentIDs(tree)].map(([id, parentID]) => ({
    id,
    name: names.get(id)!,
    parentID
  }));

  return createContentPaths(rows, toUUID(tree.rootID));
};
/** Guests' own paths, so hidden collection names never show; otherwise the workspace's. */
const loadTreeContentPaths = (
  database: DatabaseClient,
  workspaceID: string,
  tree?: AuthorizedCollectionTree
) => {
  return tree?.guest
    ? Promise.resolve(createGuestContentPaths(tree))
    : loadCurrentContentPaths(database, toUUID(workspaceID));
};
const loadAccessibleContentPaths = async (database: DatabaseClient, auth: SessionData) => {
  const tree = isGuestAuthorization(auth)
    ? await loadAuthorizedCollectionTree({ auth, database })
    : undefined;

  return loadTreeContentPaths(database, auth.workspaceID, tree);
};

export { getGuestParentIDs, loadAccessibleContentPaths, loadTreeContentPaths };
