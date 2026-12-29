import { type AssistantMessage } from "@andesine/contracts/entities";
import { dynamicTool, jsonSchema, type ToolSet } from "ai";
import { Tokenizer } from "htmlparser2";
import { DOCS_URL } from "#backend/lib/onboarding";
import { downloadPublicFile } from "#backend/lib/security";

interface PageLink {
  text: string;
  href: string;
}

const PAGE_TOOL = "read_page";
const DOCS_INDEX_URL = `${DOCS_URL}/llms.txt`;
const MAX_PAGES = 20;
const MAX_PAGE_BYTES = 2 * 1024 * 1024;
const MAX_TEXT_LENGTH = 40_000;
const MAX_RUN_TEXT_LENGTH = 200_000;
const MAX_LINKS = 1000;
const MAX_LISTED_LINKS = 200;
const TEXT_LINK_PATTERN = /\]\(<?([^)\s>]+)|https?:\/\/[^\s<>"'`)\]]*[^\s<>"'`)\].,;:!?]/g;
const UNREADABLE = "This page can't be read. Ask the member to paste its text.";
const SKIPPED_TAGS = new Set(
  "aside button footer iframe nav noscript script select style svg template textarea title".split(
    " "
  )
);
const INLINE_TAGS = new Set(
  "a abbr b bdi cite code del dfn em font i img ins kbd label mark q s samp small span strong sub sup time u var wbr".split(
    " "
  )
);
const TAG_STARTS: Record<string, string> = { li: "\n- ", td: " | ", th: " | ", pre: "\n```\n" };

/** No DOM tree, as a page made to be slow would block the server. */
const parseHTML = (html: string): { text: string; links: PageLink[] } => {
  const parts: string[] = [];
  const links: PageLink[] = [];
  const ignore = () => undefined;

  let main: string[] | undefined;
  let mainStart: number | undefined;
  let skipped = "";
  let skippedDepth = 0;
  let isCode = false;
  let lastTag = "";
  let attribute = "";
  let link: PageLink | undefined;

  const write = (value: string) => {
    if (link) link.text += value;
    if (skipped) return;

    const plain = isCode ? value : value.replace(/\s+/g, " ");

    parts.push(/\s$/.test(parts[parts.length - 1] ?? "") && !isCode ? plain.trimStart() : plain);
  };
  const openTag = (name: string) => {
    lastTag = name;
    if (name === "a") link = { text: "", href: "" };

    if (name === skipped) skippedDepth += 1;
    if (skipped) return;

    if (SKIPPED_TAGS.has(name)) {
      skipped = name;
      skippedDepth = 1;

      return;
    }

    if (name === "main") mainStart ??= parts.length;
    if (name === "pre") isCode = true;

    if (/^h[1-6]$/.test(name)) parts.push(`\n\n${"#".repeat(Number(name[1]))} `);
    else if (!INLINE_TAGS.has(name)) parts.push(TAG_STARTS[name] ?? "\n");
  };
  const closeTag = (name: string) => {
    if (name === "a" && link) {
      if (links.length < MAX_LINKS) links.push(link);
      link = undefined;
    }

    if (name === skipped) skippedDepth -= 1;
    if (skipped && !skippedDepth) skipped = "";
    if (skipped || SKIPPED_TAGS.has(name)) return;
    if (name === "main" && mainStart !== undefined) main ??= parts.slice(mainStart);

    if (name === "pre") {
      isCode = false;
      parts.push("\n```\n");
    } else if (!INLINE_TAGS.has(name) && !["td", "th"].includes(name)) {
      parts.push("\n");
    }
  };
  const addToLink = (value: string) => {
    if (link && lastTag === "a" && attribute === "href") link.href += value;
  };
  const tokenizer = new Tokenizer(
    { decodeEntities: true },
    {
      onopentagname: (start, end) => openTag(html.slice(start, end).toLowerCase()),
      onclosetag: (start, end) => closeTag(html.slice(start, end).toLowerCase()),
      ontext: (start, end) => write(html.slice(start, end)),
      ontextentity: (codePoint) => write(String.fromCodePoint(codePoint)),
      onattribname: (start, end) => (attribute = html.slice(start, end).toLowerCase()),
      onattribdata: (start, end) => addToLink(html.slice(start, end)),
      onattribentity: (codePoint) => addToLink(String.fromCodePoint(codePoint)),
      onattribend: ignore,
      oncdata: ignore,
      oncomment: ignore,
      ondeclaration: ignore,
      onend: ignore,
      onopentagend: ignore,
      onprocessinginstruction: ignore,
      onselfclosingtag: () => lastTag === "svg" && closeTag(lastTag)
    }
  );

  tokenizer.write(html);
  tokenizer.end();

  const text = (main ?? parts)
    .join("")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text, links };
};
const truncate = (text: string): string => {
  return text.length > MAX_TEXT_LENGTH
    ? `${text.slice(0, MAX_TEXT_LENGTH)}\n[The rest is left out]`
    : text;
};
const toAddress = (href: string, base?: string): string | null => {
  if (!URL.canParse(href, base)) return null;

  const url = new URL(href, base);

  if (!["http:", "https:"].includes(url.protocol)) return null;

  url.protocol = "https:";
  url.hash = "";

  return url.href.replace(/\/$/, "");
};
const listLinks = (links: Map<string, string>, pageURL: string): string => {
  const { host } = new URL(pageURL);
  const isSameSite = (address: string) => new URL(address).host === host;
  const listed = [...links]
    .filter(([, text]) => text)
    .sort(([first], [second]) => Number(isSameSite(second)) - Number(isSameSite(first)))
    .slice(0, MAX_LISTED_LINKS)
    .map(([address, text]) => `- [${text}](${address})`);

  return listed.length ? `\n\nLinks on this page:\n${listed.join("\n")}` : "";
};
const readPage = async (source: string): Promise<{ text: string; addresses: string[] }> => {
  const { body, contentType, url } = await downloadPublicFile(source, {
    accept: ["text/html", "application/xhtml+xml", "text/plain", "text/markdown"],
    maxBytes: MAX_PAGE_BYTES
  });
  const [, charset = "utf-8"] = /charset="?([\w-]+)/.exec(contentType) ?? [];
  const content = new TextDecoder(charset).decode(body);
  const links = new Map<string, string>();

  if (!contentType.includes("html")) {
    for (const [match, target = match] of content.matchAll(TEXT_LINK_PATTERN)) {
      const address = toAddress(target, url);

      if (address) links.set(address, "");
      if (links.size >= MAX_LINKS) break;
    }

    return { text: truncate(content.trim()), addresses: [...links.keys()] };
  }

  const page = parseHTML(content);

  for (const { text, href } of page.links) {
    const address = href && toAddress(href, url);

    if (address && !links.get(address)) {
      links.set(address, text.replace(/\s+/g, " ").trim().slice(0, 100));
    }
  }

  return {
    text: page.text && truncate(page.text) + listLinks(links, url),
    addresses: [...links.keys()]
  };
};
/** Only docs and linked pages, as other addresses could carry workspace content out. */
const createPageTool = (messages: AssistantMessage[]): ToolSet => {
  const memberText = messages
    .filter(({ role }) => role === "user")
    .map(({ content }) => content)
    .join("\n");
  const foundAddresses = new Set([DOCS_INDEX_URL]);

  let pages = 0;
  let textLength = 0;

  return {
    [PAGE_TOOL]: dynamicTool({
      description: `Reads a public web page as text. The full URL must be in a message of the member, or a link on a page that you read for this request, or ${DOCS_INDEX_URL}, the index of the Andesine docs. For links to entries of this workspace, use fetch.`,
      inputSchema: jsonSchema({
        type: "object",
        properties: { url: { type: "string" } },
        required: ["url"]
      }),
      execute: async (input) => {
        const { url } = input as { url: string };
        const source = url.trim().replace(/^https?:\/\//i, "");
        const isLinked =
          memberText.includes(source) || foundAddresses.has(toAddress(`https://${source}`) ?? "");

        if (!source || !isLinked) {
          return "Not read. This address is not in the member's messages or on a page that you read for this request. First read a page that the member linked, then follow its links.";
        }

        if (pages >= MAX_PAGES || textLength >= MAX_RUN_TEXT_LENGTH) {
          return "Not read. This is as much as you can read for one request. Answer with what you have, and say which pages are left.";
        }

        pages += 1;

        try {
          const { text, addresses } = await readPage(`https://${source}`);

          textLength += text.length;
          for (const address of addresses) foundAddresses.add(address);

          return text || UNREADABLE;
        } catch {
          return UNREADABLE;
        }
      }
    })
  };
};

export { createPageTool, DOCS_INDEX_URL, PAGE_TOOL };
