import {
  SCHEMA_BLOCK_TYPES,
  type SchemaDefinition,
  type SchemaField
} from "@andesine/contracts/schema";

const DOCS_URL = "https://andesine.app/docs";

const select = (label: string, options: string[]): SchemaField => ({
  id: crypto.randomUUID(),
  kind: "property",
  label,
  type: "select",
  initialValue: options[0],
  options
});
const property = (
  label: string,
  type: "text" | "date" | "url" | "checkbox" | "people" | "multi-select",
  options: string[] = []
): SchemaField => ({
  id: crypto.randomUUID(),
  kind: "property",
  label,
  type,
  initialValue:
    type === "checkbox" ? false : type === "people" || type === "multi-select" ? [] : "",
  options,
  ...(type === "people" && { multiple: true })
});
const fragment = (label: string, rich = true): SchemaField => ({
  id: crypto.randomUUID(),
  kind: "fragment",
  label,
  allowedBlocks: rich ? [...SCHEMA_BLOCK_TYPES] : [],
  initialContent: [{ type: "paragraph" }]
});
const schema = (fields: SchemaField[]): SchemaDefinition => ({ formatVersion: 1, fields });

export { DOCS_URL, fragment, property, schema, select };
