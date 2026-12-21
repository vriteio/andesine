import { deleteTrash } from "./delete";
import { getTrashEntry } from "./get-entry";
import { listTrash } from "./list";
import { restoreTrash } from "./restore";

const Trash = {
  list: listTrash,
  getEntry: getTrashEntry,
  restore: restoreTrash,
  delete: deleteTrash
};

export { Trash };
