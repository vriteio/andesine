import { type CommentProposal } from "@andesine/contracts/entities";
import {
  findSchemaField,
  getSchemaFieldName,
  type SchemaField,
  type SchemaProperty
} from "@andesine/contracts/schema";

interface FieldInput {
  id?: string;
  name: string;
  kind: SchemaField["kind"];
  type?: SchemaProperty["type"];
  optional?: boolean;
  options?: string[];
  multiple?: boolean;
  allowedBlocks?: string[];
  initialValue?: unknown;
  initialContent?: string;
}

type FieldChange = NonNullable<CommentProposal["changes"][number]["fields"]>[number];

const getType = (field: Pick<FieldInput, "kind" | "type">) => field.type ?? field.kind;
const describeOptions = (label: string, options: string[]): string[] => {
  return options.length ? [`${label}: ${options.join(", ")}`] : [];
};
const describePropertyChange = (field: FieldInput, current: SchemaProperty): string[] => {
  const { options = current.options, multiple = current.multiple ?? false } = field;
  const hasNewInitialValue =
    field.initialValue !== undefined &&
    JSON.stringify(field.initialValue) !== JSON.stringify(current.initialValue);

  return [
    ...describeOptions(
      "Adds options",
      options.filter((option) => !current.options.includes(option))
    ),
    ...describeOptions(
      "Removes options",
      current.options.filter((option) => !options.includes(option))
    ),
    ...(multiple === (current.multiple ?? false)
      ? []
      : [multiple ? "Holds many people" : "Holds one person"]),
    ...(hasNewInitialValue ? ["New initial value"] : [])
  ];
};
const describeFieldChange = (field: FieldInput, current: SchemaField): string[] => {
  const name = getSchemaFieldName(current);
  const wasOptional = current.optional ?? false;
  const isOptional = field.optional ?? wasOptional;
  const changes = [
    ...(field.name === name ? [] : [`Was ${name}`]),
    ...(isOptional === wasOptional ? [] : [isOptional ? "Now optional" : "Now required"])
  ];

  if (getType(field) !== getType(current)) {
    return [...changes, "New type", ...describeOptions("Options", field.options ?? [])];
  }

  if (current.kind === "property") return [...changes, ...describePropertyChange(field, current)];

  const blocks = new Set<string>(current.allowedBlocks);
  const hasNewBlocks =
    field.allowedBlocks &&
    (field.allowedBlocks.length !== blocks.size ||
      field.allowedBlocks.some((block) => !blocks.has(block)));

  return [
    ...changes,
    ...(hasNewBlocks ? ["New allowed blocks"] : []),
    ...(field.initialContent === undefined ? [] : ["New initial content"])
  ];
};
const getSchemaChanges = (fields: FieldInput[] | null, current: SchemaField[]): FieldChange[] => {
  const claimedIDs = new Set(fields?.flatMap(({ id }) => id ?? []));
  const keptIDs = new Set<string>();
  const changes = (fields ?? []).map((field): FieldChange => {
    const currentField = findSchemaField(current, field, claimedIDs);
    const notes = currentField
      ? describeFieldChange(field, currentField)
      : describeOptions("Options", field.options ?? []);

    if (currentField) keptIDs.add(currentField.id);

    return {
      name: field.name,
      type: getType(field),
      optional: field.optional ?? currentField?.optional,
      state: currentField ? (notes.length ? "changed" : "kept") : "added",
      note: notes.join("\n") || null
    };
  });
  const removed = current
    .filter(({ id }) => !keptIDs.has(id))
    .map((field): FieldChange => {
      return {
        name: getSchemaFieldName(field),
        type: getType(field),
        optional: field.optional,
        state: "removed",
        note: null
      };
    });

  return [...changes, ...removed];
};

export { getSchemaChanges };
export type { FieldInput };
