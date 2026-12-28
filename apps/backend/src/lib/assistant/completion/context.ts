import { type SchemaField } from "@andesine/contracts/schema";
import { type SearchDocument } from "@andesine/server/search";
import { redis } from "#backend/lib/adapters";

interface CompletionContext {
  notes: SearchDocument[];
  fields: SchemaField[];
  siblings: string[];
  pages: SearchDocument[];
}

const CONTEXT_TTL_SECONDS = 600;
const MAX_NOTE_LENGTH = 1200;
const MAX_PAGE_LENGTH = 1500;

const getContextKey = (memberID: string, entryID: string) => {
  return `assistant-completion:${memberID}:${entryID}`;
};
const formatDocuments = (documents: SearchDocument[], maxLength: number): string => {
  return documents
    .map(({ title, headingPath, content, propertyText }) => {
      const text = [...propertyText, content].filter(Boolean).join("\n").slice(0, maxLength);

      return `## ${[title, ...headingPath].join(" > ")}\n${text}`;
    })
    .join("\n\n");
};
const removePastLines = (notes: string): string => {
  const today = new Date().toISOString().slice(0, 10);

  return notes
    .split("\n")
    .filter((line) => (/\(until (\d{4}-\d{2}-\d{2})\)/.exec(line)?.[1] ?? today) >= today)
    .join("\n");
};
const formatField = (field: SchemaField): string => {
  const hasOptions = field.kind === "property" && field.options.length > 0;

  return hasOptions ? `${field.label} (${field.options.join(", ")})` : field.label;
};
/** Most stable parts first, for the provider's prompt cache. */
const formatCompletionContext = (context: CompletionContext): string => {
  const sections = [
    ["Workspace notes", removePastLines(formatDocuments(context.notes, MAX_NOTE_LENGTH))],
    ["Fields of the entry", context.fields.map(formatField).join("; ")],
    ["Other entries in the collection", context.siblings.join("; ")],
    ["Related entries", formatDocuments(context.pages, MAX_PAGE_LENGTH)]
  ];

  return sections.flatMap(([label, text]) => (text ? [`# ${label}\n${text}`] : [])).join("\n\n");
};
// Cached for 10 minutes, also after access changes.
const saveCompletionContext = async (
  memberID: string,
  entryID: string,
  context: CompletionContext
): Promise<void> => {
  await redis.set(getContextKey(memberID, entryID), formatCompletionContext(context), {
    EX: CONTEXT_TTL_SECONDS
  });
};
const loadCompletionContext = async (memberID: string, entryID: string): Promise<string> => {
  return (await redis.get(getContextKey(memberID, entryID))) ?? "";
};

export { loadCompletionContext, saveCompletionContext };
