import { createCollection } from "./create";
import { deleteCollections } from "./delete";
import { getCollection } from "./get";
import { listCollections } from "./list";
import { moveCollection } from "./move";
import { updateCollection } from "./update";
import { setCollectionRestricted } from "./set-restricted";
import { listCollectionAccess } from "./list-access";
import { setCollectionAccess } from "./set-access";

const Collections = {
  create: createCollection,
  get: getCollection,
  list: listCollections,
  delete: deleteCollections,
  update: updateCollection,
  setRestricted: setCollectionRestricted,
  listAccess: listCollectionAccess,
  setAccess: setCollectionAccess,
  move: moveCollection
};

export { Collections };
