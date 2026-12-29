import clsx from "clsx";
import { marked, Renderer, Tokenizer, type Tokens } from "marked";
import { type Component, createEffect, createMemo, For } from "solid-js";

interface LinkItem {
  name?: string;
  icon: string;
}
interface MarkdownProps {
  class?: string;
  content: string;
  getLinkItem?(href: string): LinkItem | undefined;
  onLinkClick?(href: string, event: MouseEvent): void;
}

type MarkdownBlockProps = Pick<MarkdownProps, "content" | "getLinkItem">;

const LANGUAGE_CLASS = "language-";
const CITATION_PATTERN = /^\[(\d+)\]$/;

const escapeHTML = (value: string): string => {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};
const isSafeLink = (href: string): boolean => {
  try {
    const url = new URL(href);

    return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:";
  } catch {
    return false;
  }
};
// HTML stays text; a lone tag could leave the text after it unescaped.
const createTokenizer = (): Tokenizer => {
  const tokenizer = new Tokenizer();

  tokenizer.html = () => undefined;
  tokenizer.tag = () => undefined;

  return tokenizer;
};
const markedOptions = {
  async: false,
  breaks: true,
  gfm: true,
  tokenizer: createTokenizer()
} as const;
const createRenderer = (getLinkItem?: MarkdownProps["getLinkItem"]): Renderer => {
  const renderer = new Renderer();
  const renderTable = renderer.table;

  renderer.image = ({ text }: Tokens.Image): string => escapeHTML(text);
  renderer.link = function ({ href, title, text, tokens }: Tokens.Link): string {
    const content = this.parser.parseInline(tokens);

    if (!isSafeLink(href)) return content;

    const item = getLinkItem?.(href);
    const label = item?.name && text === href ? escapeHTML(item.name) : content;
    const tooltip = item?.name ?? title;
    const titleAttribute = tooltip ? ` title="${escapeHTML(tooltip)}"` : "";
    const [, citation] = CITATION_PATTERN.exec(text) ?? [];

    if (citation) {
      return `<a data-citation href="${escapeHTML(href)}"${titleAttribute} aria-label="Source ${citation}" target="_blank" rel="noopener noreferrer">[${citation}]</a>`;
    }

    const icon = `<span class="${item?.icon ?? "i-lucide:globe"}" aria-hidden="true"></span>`;

    return `<a href="${escapeHTML(href)}"${titleAttribute} target="_blank" rel="noopener noreferrer">${icon}${label}</a>`;
  };
  renderer.table = function (token: Tokens.Table): string {
    return `<div data-table>${renderTable.call(this, token)}</div>`;
  };

  return renderer;
};
const renderMarkdown = (content: string, getLinkItem?: MarkdownProps["getLinkItem"]): string => {
  return marked.parse(content, { ...markedOptions, renderer: createRenderer(getLinkItem) });
};

const highlightBlocks = async (element: HTMLElement): Promise<void> => {
  const blocks = element.querySelectorAll(`pre > code[class^="${LANGUAGE_CLASS}"]`);

  if (!blocks.length) return;

  // Lazy, as it brings the editor's languages.
  const { highlightCode } = await import("@andesine/editor/highlight-code");

  for (const block of blocks) {
    const language = block.className.slice(LANGUAGE_CLASS.length);
    const tokens = await highlightCode(block.textContent ?? "", language);

    block.replaceChildren(
      ...tokens.map(({ kind, text }) => {
        const token = document.createElement("span");

        token.textContent = text;
        if (kind) token.style.color = `var(--syntax-${kind})`;

        return token;
      })
    );
  }
};
const MarkdownBlock: Component<MarkdownBlockProps> = (props) => {
  const html = createMemo(() => renderMarkdown(props.content, props.getLinkItem));

  let elementRef: HTMLDivElement | undefined;

  createEffect(() => {
    html();
    highlightBlocks(elementRef!).catch((error: unknown) => {
      console.error("Failed to highlight code", error);
    });
  });

  return <div ref={elementRef} class="contents" innerHTML={html()} />;
};
const Markdown: Component<MarkdownProps> = (props) => {
  // Separate blocks, so only the last one updates as the content grows.
  const blocks = createMemo(() => {
    const tokens = marked.lexer(props.content, markedOptions);

    return tokens.filter(({ type }) => type !== "space").map(({ raw }) => raw);
  });
  const handleClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest("a") : null;
    const href = target?.getAttribute("href");

    if (href) props.onLinkClick?.(href, event);
  };

  return (
    <div
      class={clsx("markdown break-words text-base leading-7", props.class)}
      onClick={handleClick}
    >
      <For each={blocks()}>
        {(block) => <MarkdownBlock content={block} getLinkItem={props.getLinkItem} />}
      </For>
    </div>
  );
};

export { Markdown };
export type { MarkdownProps };
