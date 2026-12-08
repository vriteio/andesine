import { createGroup } from "./create";
import { deleteGroup } from "./delete";
import { type GroupDetails, listGroups } from "./list";
import { updateGroup } from "./update";
import { listGroupAccess } from "./list-access";
import { setGroupAccess } from "./set-access";

const Groups = {
  create: createGroup,
  delete: deleteGroup,
  list: listGroups,
  update: updateGroup,
  listAccess: listGroupAccess,
  setAccess: setGroupAccess
};

export { Groups };
export type { GroupDetails };
