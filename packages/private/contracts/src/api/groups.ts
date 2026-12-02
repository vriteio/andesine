import { groupType } from "../entities/groups";
import { id } from "../primitives/id";
import { MAX_COLLECTION_GRANTS } from "../limits";
import * as z from "zod";
import { baseContract, sessionContract } from "./base";
import { collectionGrantType } from "./schemas/memberships";

const groupDetailsType = groupType.extend({
  invitationIDs: z.array(id()).describe("IDs of pending invitations assigned to the group"),
  memberIDs: z.array(id()).describe("IDs of active memberships assigned to the group")
});
const groupsContract = baseContract.prefix("/groups").router({
  list: sessionContract.route({ method: "GET", path: "/" }).output(z.array(groupDetailsType)),
  create: sessionContract
    .route({ method: "POST", path: "/" })
    .input(groupDetailsType.omit({ id: true }))
    .output(groupDetailsType),
  update: sessionContract
    .route({ method: "PATCH", path: "/{id}" })
    .input(groupDetailsType)
    .output(z.void()),
  listAccess: sessionContract
    .route({ method: "GET", path: "/{id}/access" })
    .input(z.object({ id: groupType.shape.id }))
    .output(z.object({ collections: z.array(collectionGrantType) })),
  /** Restricted collections apply to the group's people; others, outside them, to its guests. */
  setAccess: sessionContract
    .route({ method: "PUT", path: "/{id}/access" })
    .input(
      z.object({
        id: groupType.shape.id,
        collections: z.array(collectionGrantType).max(MAX_COLLECTION_GRANTS)
      })
    )
    .output(z.void()),
  delete: sessionContract
    .route({ method: "DELETE", path: "/{id}" })
    .input(z.object({ id: groupType.shape.id }))
    .output(z.void())
});

export { groupsContract };
