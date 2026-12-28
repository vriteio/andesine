import type { JSONContent } from "@tiptap/core";
import type { Fragment } from "@tiptap/pm/model";
import { MEMBERSHIP_ID_PATTERN } from "@andesine/document";

interface PromptItem {
  name?: string;
  icon: string;
}
interface PromptOption {
  href: string;
  name: string;
  icon: string;
  detail?: string;
  group: string;
}
interface PromptItems {
  search(query: string): PromptOption[];
  get(href: string): PromptItem | undefined;
}
interface PromptText {
  type: "text";
  text: string;
}
interface PromptMention {
  type: "mention";
  id: string;
  name: string;
}
interface PromptReference {
  type: "reference";
  href: string;
  name: string;
}

type PromptPart = PromptText | PromptMention | PromptReference;

/** Links, so the assistant reads their names and IDs. */
const LINK_PATTERN = new RegExp(
  `\\[([^\\[\\]\\n]*)\\]\\((?:member:(${MEMBERSHIP_ID_PATTERN})|(https?://[^\\s()]+))\\)`,
  "g"
);

const toLink = (name: string, href: string) => `[${name.replace(/[[\]\n]/g, " ")}](${href})`;
const splitPrompt = (content: string, getItem: PromptItems["get"]): PromptPart[] => {
  const parts: PromptPart[] = [];

  let end = 0;

  for (const match of content.matchAll(LINK_PATTERN)) {
    const [link, name, id, href] = match;

    if (href && !getItem(href)) continue;
    if (match.index > end) parts.push({ type: "text", text: content.slice(end, match.index) });

    parts.push(id ? { type: "mention", id, name } : { type: "reference", href, name });
    end = match.index + link.length;
  }

  if (end < content.length) parts.push({ type: "text", text: content.slice(end) });

  return parts;
};
const parsePrompt = (content: string, getItem: PromptItems["get"]): JSONContent[] => {
  return splitPrompt(content, getItem).flatMap((part): JSONContent[] => {
    if (part.type === "mention") return [{ type: "mention", attrs: { id: part.id } }];

    if (part.type === "reference") {
      return [{ type: "reference", attrs: { href: part.href, name: part.name } }];
    }

    return part.text
      .split(/\r?\n/)
      .flatMap((text, index) => [
        ...(index ? [{ type: "hardBreak" }] : []),
        ...(text ? [{ type: "text", text }] : [])
      ]);
  });
};
const serializePrompt = (
  content: Fragment,
  getPersonName: (id: string) => string | undefined
): string => {
  let text = "";

  content.descendants(({ type, attrs, text: nodeText }) => {
    if (type.name === "text") text += nodeText;
    if (type.name === "hardBreak") text += "\n";
    if (type.name === "reference") text += toLink(attrs.name, attrs.href);

    if (type.name === "mention") {
      text += toLink(`@${getPersonName(attrs.id) ?? "Unknown"}`, `member:${attrs.id}`);
    }
  });

  return text;
};
const toPlainPrompt = (content: string): string => content.replace(LINK_PATTERN, "$1");

export { parsePrompt, serializePrompt, splitPrompt, toPlainPrompt };
export type { PromptItem, PromptItems, PromptOption };
