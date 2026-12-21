import {
  loadPublishedTrashIDs,
  loadTrash,
  toTrashItemID,
  type Trash,
  type TrashItem
} from "#backend/lib/content";
import { type AuthorizedCollectionTree, withAuthorization } from "#backend/lib/policy";

interface ListedTrashItem {
  id: string;
  kind: TrashItem["kind"];
  name: string;
  parentID: string | null;
  path: string;
  deletedAt: string;
  published: boolean;
}

const canReadTrashItem = (authorization: AuthorizedCollectionTree, item: TrashItem) => {
  return item.kind === "entry"
    ? authorization.canEntry(item.containerID, "entry:read")
    : authorization.canCollection(item.id, "collection:read");
};
/** Deleted items the caller can read, newest first; children follow their deleted collection. */
const listTrash = withAuthorization<object, Trash, { items: ListedTrashItem[] }>(
  {
    includeDeleted: true,
    resolve: ({ database, workspaceID }) => loadTrash(database, workspaceID),
    transaction: "atomic",
    tree: true
  },
  async ({ authorization, database, resolved, workspaceID }) => {
    const publishedIDs = await loadPublishedTrashIDs(database, workspaceID, resolved);
    const items = resolved.items.filter((item) => canReadTrashItem(authorization, item));
    const listedIDs = new Set(items.map(({ id }) => id));

    return {
      items: items
        .sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime())
        .map((item) => {
          const parent = item.trashParentID ? resolved.get(item.trashParentID) : undefined;

          return {
            id: toTrashItemID(item),
            kind: item.kind,
            name: item.name,
            parentID: parent && listedIDs.has(parent.id) ? toTrashItemID(parent) : null,
            path: item.path,
            deletedAt: item.deletedAt.toISOString(),
            published: publishedIDs.has(item.id)
          };
        })
    };
  }
);

export { listTrash };
