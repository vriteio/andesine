import { type AssistantSavedCommand } from "@andesine/contracts/entities";
import { type ContentBlock, getHeadings } from "@andesine/mcp";

const MAX_COMMANDS = 50;
const MAX_NAME_LENGTH = 100;
const MAX_REQUEST_LENGTH = 5000;

const toText = (mdx: string): string => mdx.replace(/\\([^\w\s])/g, "$1").trim();
/** Each heading is a command; the blocks up to the next one are its request. */
const parseSavedCommands = (blocks: ContentBlock[]): AssistantSavedCommand[] => {
  const headings = getHeadings(blocks);

  return headings
    .map(({ index, text }, position) => {
      const content = blocks.slice(index + 1, headings[position + 1]?.index);
      const request = toText(content.map(({ mdx }) => mdx).join("\n\n"));
      const name = toText(text).slice(0, MAX_NAME_LENGTH);

      return { name, request: (request || name).slice(0, MAX_REQUEST_LENGTH) };
    })
    .filter(({ name }) => name)
    .slice(0, MAX_COMMANDS);
};

export { parseSavedCommands };
