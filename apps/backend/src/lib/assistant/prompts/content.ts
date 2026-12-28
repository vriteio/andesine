import { type CommentProposal } from "@andesine/contracts/entities";
import { getHeadings } from "@andesine/mcp";
import { randomBytes } from "node:crypto";

interface PromptEntry {
  id: string;
  name: string;
  blocks: Array<{ id: string; mdx: string; type: string }>;
}

const MAX_ENTRY_LENGTH = 40_000;

/** The random tag keeps the text from closing it and posing as a request. */
const quoteContent = (text: string): string => {
  const tag = `content_${randomBytes(4).toString("hex")}`;

  return `<${tag}>\n${text}\n</${tag}>`;
};
const formatOutline = (blocks: PromptEntry["blocks"], shown: PromptEntry["blocks"]): string => {
  const headings = getHeadings(blocks);
  const firstIndex = blocks.findIndex((block) => !shown.includes(block));
  const isLeftOut = ({ index }: (typeof headings)[number]) => !shown.includes(blocks[index]);
  const cutHeading = headings.filter(({ index }) => index < firstIndex).pop();
  const sections = headings
    .filter((heading) => heading === cutHeading || isLeftOut(heading))
    .map(({ id, level, text }) => `${"  ".repeat(level - 1)}- ${text} [${id}]`);

  return [
    "[The entry is longer, and only a part of it is above. Before you answer or edit anything that can depend on the rest, read it with fetch: the sections that you need, by their IDs, with format blocks.]",
    ...(sections.length
      ? [`Sections that are cut or left out:\n${quoteContent(sections.join("\n"))}`]
      : [])
  ].join("\n");
};
const formatBlocks = (blocks: PromptEntry["blocks"], keptIDs: string[] = []): string => {
  let length = 0;

  const shown = blocks.filter(({ id, mdx }) => {
    const fits = length < MAX_ENTRY_LENGTH;

    length += mdx.length;

    return fits || keptIDs.includes(id);
  });
  // An empty entry can have an empty block without an ID.
  const text = shown
    .filter(({ id, mdx }) => id || mdx)
    .map(({ id, mdx }) => `[${id}]\n${mdx}`)
    .join("\n\n");

  if (!text) return "The entry is empty. Insert with empty blockIDs.";

  const content = quoteContent(text);

  return shown.length < blocks.length ? `${content}\n\n${formatOutline(blocks, shown)}` : content;
};
const describeProposal = ({ state, changes }: CommentProposal): string => {
  const lines = changes.map(({ title, fields = [] }) => {
    const details = fields.map(({ name, type, optional, state: fieldState, note }) => {
      const parts = [type, optional ? "optional" : "required", fieldState, note];

      return `  - ${name}: ${parts.filter(Boolean).join(", ").replaceAll("\n", ", ")}`;
    });

    return [`- ${title}`, ...details].join("\n");
  });

  return `Proposed changes (${state}):\n${lines.join("\n")}`;
};

export { describeProposal, formatBlocks, quoteContent };
export type { PromptEntry };
