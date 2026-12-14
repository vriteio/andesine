import { normalizeResourceName } from "./normalize-resource-name";
import { MEMBERSHIP_ID_PATTERN } from "./mentions";
import { normalizeSourceName } from "./normalize-source-name";
import type { ContentNode } from "./types";

interface ContentFragment {
  name: string;
  content: ContentNode;
}
interface ContentProperty {
  name: string;
  type: PropertyType;
  value: PropertyValue;
}
interface ContentBlocks {
  fragments: Record<string, ContentFragment>;
  properties: Record<string, ContentProperty>;
}
interface PeopleValue {
  id: string;
  label: string;
  ids: string[];
}
type PropertyType =
  "text" | "number" | "checkbox" | "date" | "url" | "select" | "multi-select" | "people";
type PropertyValue = string | number | boolean | string[] | null;

const MEMBERSHIP_ID_REGEX = new RegExp(`^${MEMBERSHIP_ID_PATTERN}$`);
const PROPERTY_TYPES: PropertyType[] = [
  "text",
  "number",
  "checkbox",
  "date",
  "url",
  "select",
  "multi-select",
  "people"
];
const isMembershipID = (value: unknown): value is string => {
  return typeof value === "string" && MEMBERSHIP_ID_REGEX.test(value);
};
const getContentFieldFallback = (kind: "fragment" | "property"): string => {
  return kind === "fragment" ? "Content" : "Property";
};
const getContentFieldName = (kind: "fragment" | "property", label: unknown): string => {
  return normalizeSourceName(label, getContentFieldFallback(kind));
};
const getContentFieldKey = (kind: "fragment" | "property", label: unknown): string => {
  return normalizeResourceName(
    getContentFieldName(kind, label),
    getContentFieldFallback(kind).toLowerCase()
  );
};
const getUniqueBlockName = (record: Record<string, unknown>, name: string): string => {
  let uniqueName = name;
  let suffix = 1;

  while (Object.prototype.hasOwnProperty.call(record, uniqueName)) {
    suffix += 1;
    uniqueName = `${name}${suffix}`;
  }

  return uniqueName;
};
const isArrayPropertyType = (type: unknown, multiple: unknown): boolean => {
  return type === "multi-select" || (type === "people" && multiple === true);
};
const normalizePropertyValue = (node: ContentNode): PropertyValue => {
  const type = node.attrs?.type;
  const value = node.attrs?.value;
  const isArrayValue = isArrayPropertyType(type, node.attrs?.multiple);

  if (type === "checkbox") return value === true;

  if (type === "number") {
    if (typeof value !== "string" && typeof value !== "number") return null;

    const numberValue = Number(value);

    return value === "" || !Number.isFinite(numberValue) ? null : numberValue;
  }

  if (isArrayValue) {
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  }

  return typeof value === "string" ? value : "";
};
const normalizePropertyType = (type: unknown): PropertyType => {
  if (typeof type === "string" && PROPERTY_TYPES.includes(type as PropertyType)) {
    return type as PropertyType;
  }

  return "text";
};
const getContentBlocks = (content: ContentNode): ContentBlocks => {
  const fragments: ContentBlocks["fragments"] = {};
  const properties: ContentBlocks["properties"] = {};

  for (const node of content.content || []) {
    if (node.type === "fragment") {
      const sourceName = normalizeSourceName(node.attrs?.name, "Content");
      const normalizedName = getContentFieldKey("fragment", sourceName);
      const name = getUniqueBlockName(fragments, normalizedName);

      fragments[name] = {
        name: sourceName,
        content: { type: "doc", content: node.content || [] }
      };
    }

    if (node.type === "property") {
      const sourceName = normalizeSourceName(node.attrs?.label, "Property");
      const type = normalizePropertyType(node.attrs?.type);
      const normalizedName = getContentFieldKey("property", sourceName);
      const name = getUniqueBlockName(properties, normalizedName);

      properties[name] = {
        name: sourceName,
        type,
        value: normalizePropertyValue(node)
      };
    }
  }

  return { fragments, properties };
};
const getPeopleValues = (content: ContentNode): PeopleValue[] => {
  return (content.content || [])
    .filter((node) => node.type === "property" && node.attrs?.type === "people")
    .map((node) => {
      const label = normalizeSourceName(node.attrs?.label, "Property");
      const id = [node.attrs?.id, node.attrs?.schemaFieldID].find(Boolean) || label;
      const ids = [node.attrs?.value].flat().filter(isMembershipID);

      return { id: String(id), label, ids: [...new Set(ids)] };
    });
};
const getContentTitle = (content: ContentNode): string => {
  const getText = (node: ContentNode): string => {
    return `${node.text || ""}${(node.content || []).map(getText).join("")}`;
  };
  const title = content.content?.find(({ type }) => type === "title");

  return title ? getText(title).normalize("NFC").trim() || "Untitled" : "Untitled";
};

export {
  getContentBlocks,
  getContentFieldKey,
  getContentFieldName,
  getContentTitle,
  getPeopleValues,
  isArrayPropertyType,
  isMembershipID,
  normalizePropertyType
};
export type { ContentBlocks, ContentFragment, ContentProperty, PropertyType, PropertyValue };
