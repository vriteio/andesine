import { contents, entries, type DatabaseTransaction as Database } from "@andesine/server/database";
import { migrateSchemaContentState, removeContentSchema } from "@andesine/server/schema";
import { type SchemaDefinition } from "@andesine/contracts/schema";
import { type ContentNode } from "@andesine/document";
import { toEntryID, toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { getOpenDocumentContent } from "#backend/collaboration";
import { type AuthorizedCollectionTree } from "#backend/lib/policy";
import { readStoredContent } from "./stored-content";

/** The current content of an entry in .Templates, with its unsaved live edits. */
const loadTemplateContent = async (
  database: Database,
  workspaceID: string,
  authorization: AuthorizedCollectionTree,
  templateID: string
): Promise<ContentNode> => {
  const [row] = await database
    .select({
      collectionID: entries.collectionID,
      state: contents.state,
      document: contents.document
    })
    .from(entries)
    .innerJoin(contents, eq(contents.entryID, entries.id))
    .where(
      and(
        eq(entries.workspaceID, workspaceID),
        eq(entries.id, toUUID(templateID)),
        isNull(entries.deletedAt)
      )
    );
  if (!row) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Template not found",
      data: { hints: ["Use an entry in /.Templates; get_tree with path /.Templates lists them."] }
    });
  }

  authorization.assertEntryAction(row.collectionID, "entry:read");

  const open = await getOpenDocumentContent(toEntryID(toUUID(templateID)), workspaceID);

  return open?.document ?? readStoredContent(row.state, row.document);
};
/**
 * A template, or any entry, as a new entry's initial document, the same way a schema migration
 * moves content: matching fields, other blocks to the first fragment that allows them.
 */
const applyTemplateContent = (
  template: ContentNode,
  schema: SchemaDefinition | null | undefined
): ContentNode => {
  if (schema) {
    return migrateSchemaContentState({
      initialMode: "new-entry",
      document: template,
      schema,
      state: null
    }).document;
  }

  const { document } = removeContentSchema(template);
  const hasBody = document.content?.some((node) => node.type !== "title");

  // The document schema needs a block after the title.
  return hasBody
    ? document
    : { ...document, content: [...(document.content ?? []), { type: "paragraph" }] };
};

export { applyTemplateContent, loadTemplateContent };
