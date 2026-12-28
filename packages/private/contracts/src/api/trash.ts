import { contentNodeType } from "@andesine/document";
import { MAX_BULK_ITEMS } from "../limits";
import { id } from "../primitives/id";
import * as z from "zod";
import { authenticatedContract, baseContract } from "./base";

const trashItemType = z.object({
  id: id().describe("ID of the deleted entry or collection"),
  kind: z.enum(["entry", "collection"]),
  name: z.string(),
  parentID: id()
    .nullable()
    .describe("The deleted collection that this item was deleted with, or null at the top"),
  path: z.string().describe("Name path before the delete"),
  deletedAt: z.iso.datetime(),
  published: z
    .boolean()
    .describe(
      "A published version still has it, so it can't be deleted permanently until a publish"
    )
});
const trashIDsType = z.object({
  ids: z
    .array(id())
    .min(1)
    .max(MAX_BULK_ITEMS)
    .describe("IDs of trash items; children of a selected collection come with it")
});

const trashContract = baseContract.prefix("/trash").router({
  list: authenticatedContract
    .route({
      summary: "List the trash",
      description:
        "Lists deleted entries and collections, newest first. Items deleted with a collection have its ID as parentID. Items are removed for good 30 days after the delete.",
      tags: ["trash"],
      method: "GET",
      path: "/"
    })
    .meta({ required: { session: true, key: ["read:entries", "read:collections"] } })
    .input(z.object({}))
    .output(z.object({ data: z.array(trashItemType) })),
  getEntry: authenticatedContract
    .route({
      summary: "Read a deleted entry",
      description: "Returns the content of an entry in the trash, read-only.",
      tags: ["trash"],
      method: "GET",
      path: "/entries/{id}"
    })
    .meta({ example: { id: "ent_example" } })
    .meta({ required: { session: true, key: ["read:entries"] } })
    .input(z.object({ id: id() }))
    .output(
      z.object({
        id: id(),
        name: z.string(),
        path: z.string(),
        deletedAt: z.iso.datetime(),
        content: contentNodeType
      })
    ),
  restore: authenticatedContract
    .route({
      summary: "Restore from the trash",
      description:
        "Restores items, with what was deleted with them, to their old parent. When the parent is gone, they go to the top level; a name in use gets a number. When the schema changed since the delete, a restore can start a schema migration, which needs confirmedDataLoss.",
      tags: ["trash"],
      method: "POST",
      path: "/restore"
    })
    .meta({ example: { ids: ["ent_example"] } })
    .meta({ required: { session: true, key: ["entries", "collections"] } })
    .input(
      trashIDsType.extend({
        confirmedDataLoss: z
          .boolean()
          .default(false)
          .describe("Confirmation that a schema migration caused by the restore can remove content")
      })
    )
    .output(z.void()),
  delete: authenticatedContract
    .route({
      summary: "Delete from the trash permanently",
      description:
        "Removes items, with what was deleted with them, for good. Items in a published version can't be removed until a publish removes them.",
      tags: ["trash"],
      method: "POST",
      path: "/delete"
    })
    .meta({ example: { ids: ["ent_example"] } })
    .meta({ required: { session: true, key: ["entries", "collections"] } })
    .input(trashIDsType)
    .output(z.void())
});

export { trashContract };
