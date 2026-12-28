import { createHash } from "node:crypto";
import { type SchemaDefinition } from "@andesine/contracts/schema";
import { type ContentNode } from "@andesine/document";

const normalizeValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(normalizeValue);

  if (typeof value !== "object" || value === null) return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([firstKey], [secondKey]) => firstKey.localeCompare(secondKey))
      .map(([key, item]) => [key, normalizeValue(item)])
  );
};
const hashSchemaValue = (value: unknown): string => {
  const normalizedValue = normalizeValue(value);

  return createHash("sha256").update(JSON.stringify(normalizedValue)).digest("hex");
};
const withoutBlockID = (node: ContentNode): ContentNode => {
  // A mention's id is a member, not a block ID.
  if (node.type === "mention") return node;

  const { attrs, content, ...otherProps } = node;
  const { id: _id, ...otherAttrs } = attrs ?? {};

  return {
    ...otherProps,
    ...(Object.keys(otherAttrs).length > 0 && { attrs: otherAttrs }),
    ...(content && { content: content.map(withoutBlockID) })
  };
};
/** The editor adds and changes block IDs by itself. */
const hashSchemaDefinition = (definition: SchemaDefinition): string => {
  const fields = definition.fields.map((field) => {
    if (field.kind === "property") return field;

    return { ...field, initialContent: field.initialContent.map(withoutBlockID) };
  });

  return hashSchemaValue({ ...definition, fields });
};

export { hashSchemaDefinition, hashSchemaValue };
