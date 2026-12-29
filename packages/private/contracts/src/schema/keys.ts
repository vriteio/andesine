import { getContentFieldKey, getContentFieldName } from "@andesine/document";
import { type SchemaField } from "./definition";

interface SchemaFieldTarget {
  id?: string;
  kind: SchemaField["kind"];
  name: string;
}
interface SchemaFieldKeyConflict {
  key: string;
  kind: SchemaField["kind"];
  fieldIDs: string[];
}

const getSchemaFieldKey = (field: Pick<SchemaField, "kind" | "label">): string => {
  return getContentFieldKey(field.kind, field.label);
};
const getSchemaFieldName = (field: Pick<SchemaField, "kind" | "label">): string => {
  return getContentFieldName(field.kind, field.label);
};
const findSchemaField = (
  fields: SchemaField[],
  input: SchemaFieldTarget,
  claimedIDs: Set<string>
): SchemaField | undefined => {
  const key = getSchemaFieldKey({ kind: input.kind, label: input.name });

  return fields.find((field) => {
    if (input.id) return field.id === input.id;

    return !claimedIDs.has(field.id) && getSchemaFieldKey(field) === key;
  });
};
const getSchemaFieldKeyConflicts = (fields: Array<SchemaField>): SchemaFieldKeyConflict[] => {
  const namespaces = {
    fragment: new Map<string, string[]>(),
    property: new Map<string, string[]>()
  };
  const conflicts: SchemaFieldKeyConflict[] = [];

  for (const field of fields) {
    const key = getSchemaFieldKey(field);
    const fieldIDs = namespaces[field.kind].get(key) || [];

    fieldIDs.push(field.id);
    namespaces[field.kind].set(key, fieldIDs);
  }

  for (const kind of ["fragment", "property"] as const) {
    for (const [key, fieldIDs] of namespaces[kind]) {
      if (fieldIDs.length > 1) conflicts.push({ key, kind, fieldIDs });
    }
  }

  return conflicts;
};

export { findSchemaField, getSchemaFieldKey, getSchemaFieldKeyConflicts, getSchemaFieldName };
export type { SchemaFieldKeyConflict };
