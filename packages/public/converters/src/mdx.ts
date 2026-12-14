import remarkMDX from "remark-mdx";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import { createConverter } from "./core";
import { createMarkdownAdapter } from "./markdown/adapter";
import { element, isJSONValue, ConversionError } from "./utils";
import { staticExpression } from "./static-expression";
import type { MarkdownNode } from "./markdown/decode";
import type { ConverterOptions, FormatAdapter } from "./types";

type MDXNode = MarkdownNode | MdxJsxFlowElement;
type MDXOptions = ConverterOptions<MDXNode>;
type Paragraph = Extract<MarkdownNode, { type: "paragraph" }>;
type PhrasingNode = Paragraph["children"][number];
type TextElement = Extract<PhrasingNode, { type: "mdxJsxTextElement" }>;

const MENTION_ELEMENT_NAME = "Mention";
const markdown = createMarkdownAdapter(remarkMDX);
const isBlank = (node: PhrasingNode) => node.type === "text" && !node.value.trim();
const isBlockElement = (node: PhrasingNode): node is TextElement => {
  return node.type === "mdxJsxTextElement" && node.name !== MENTION_ELEMENT_NAME;
};
/**
 * A paragraph of elements only, e.g. one-line `<Step>`s in `<Steps>`: the parser reads them as
 * text, but nothing is around them, so they are blocks. Elements between text stay unsupported.
 */
const isElementParagraph = (node: MDXNode): node is Paragraph => {
  return (
    node.type === "paragraph" &&
    node.children.some(isBlockElement) &&
    node.children.every((child) => isBlockElement(child) || isBlank(child))
  );
};
const isFlowMention = (node: MDXNode): node is MdxJsxFlowElement => {
  return node.type === "mdxJsxFlowElement" && node.name === MENTION_ELEMENT_NAME;
};
const endsWithHardBreak = (source: string, offset: number): boolean => {
  return (source.slice(0, offset).match(/\\*$/)?.[0].length ?? 0) % 2 === 1;
};
/**
 * Mentions alone on a line parse as blocks, so they join the paragraph on their line or the line
 * before it, where a trailing backslash is a hard break, and the line after it.
 */
const joinMentionLines = (node: MDXNode, source: string): MDXNode => {
  if (!("children" in node)) return node;

  const children: MDXNode[] = [];

  let afterMention = false;

  for (const child of node.children as MDXNode[]) {
    const previous = children.at(-1);
    const end = previous?.position?.end.offset ?? 0;
    const gap = source.slice(end, child.position?.start.offset);
    const lineBreaks = gap.split("\n").length - 1;

    if (!isFlowMention(child)) {
      const joined = joinMentionLines(child, source);
      const isNextLine =
        afterMention && previous?.type === "paragraph" && joined.type === "paragraph";

      afterMention = false;

      if (isNextLine && lineBreaks <= 1) {
        children[children.length - 1] = {
          ...previous,
          children: [...previous.children, { type: "text", value: "\n" }, ...joined.children],
          position: previous.position &&
            joined.position && { ...previous.position, end: joined.position.end }
        };
      } else {
        children.push(joined);
      }

      continue;
    }

    const mention = { ...child, type: "mdxJsxTextElement" } as TextElement;
    const isJoined = previous?.type === "paragraph" && lineBreaks <= 1;

    afterMention = true;

    if (!isJoined) {
      children.push({ type: "paragraph", children: [mention], position: child.position });
      continue;
    }

    const hardBreak = lineBreaks === 1 && endsWithHardBreak(source, end);
    const content = previous.children.map((item, index, items) => {
      const isBackslash = hardBreak && index === items.length - 1 && item.type === "text";

      return isBackslash ? { ...item, value: item.value.slice(0, -1) } : item;
    });
    const joint: PhrasingNode = hardBreak
      ? { type: "break" }
      : { type: "text", value: lineBreaks ? "\n" : gap };

    children[children.length - 1] = {
      ...previous,
      children: [...content, joint, mention],
      position: previous.position &&
        child.position && { ...previous.position, end: child.position.end }
    };
  }

  return { ...node, children } as MDXNode;
};
/** The block form of a one-line element: its content becomes a paragraph. */
const toFlowElement = (node: TextElement): MdxJsxFlowElement => {
  const children = node.children.filter((child) => !isBlank(child));

  return {
    ...node,
    type: "mdxJsxFlowElement",
    children: children.length ? [{ type: "paragraph", children }] : []
  };
};
/** MDX adapter for createConverter(), including its parser and node/mark mappings. */
const mdxAdapter: FormatAdapter<MDXNode> = {
  ...markdown,
  parse: async (source) => joinMentionLines(await markdown.parse(source), source),
  elementName: (node) =>
    node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement"
      ? node.name || undefined
      : undefined,
  async encode(node, context) {
    if (node.type === "mention") {
      return {
        type: "mdxJsxTextElement",
        name: MENTION_ELEMENT_NAME,
        attributes: [{ type: "mdxJsxAttribute", name: "id", value: String(node.attrs?.id || "") }],
        children: []
      };
    }

    if (node.type !== "element") return markdown.encode(node, context);

    const name = String(node.attrs?.name || "Element");
    const props = (node.attrs?.props || {}) as Record<string, unknown>;
    const children = await context.children(node);

    if (!isJSONValue(props))
      throw new ConversionError("MDX element properties must be static JSON values", context.path);

    // Validate names and build a source form using the same static element rules.
    element(name, props, []);
    return {
      type: "mdxJsxFlowElement",
      name,
      attributes: Object.entries(props).map(([name, value]) => ({
        type: "mdxJsxAttribute",
        name,
        value:
          typeof value === "string"
            ? value
            : { type: "mdxJsxAttributeValueExpression", value: JSON.stringify(value) }
      })),
      children
    } as Extract<MarkdownNode, { type: "mdxJsxFlowElement" }>;
  },
  async decode(node, context) {
    if (isElementParagraph(node)) {
      return context.children(node.children.filter(isBlockElement).map(toFlowElement));
    }

    const isElement = node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement";
    const isMention = isElement && node.name === MENTION_ELEMENT_NAME;

    if (isMention) {
      const id = node.attributes.find(
        (attribute) => attribute.type === "mdxJsxAttribute" && attribute.name === "id"
      )?.value;

      if (typeof id !== "string" || !id) {
        throw new ConversionError("Mention elements require an id", context.path);
      }

      if (node.children.length) {
        throw new ConversionError("Mention elements can't have content", context.path);
      }

      const mention = { type: "mention", attrs: { id } };

      // A mention alone on its line parses as a block.
      return node.type === "mdxJsxFlowElement"
        ? { type: "paragraph", content: [mention] }
        : mention;
    }

    if (node.type !== "mdxJsxFlowElement") return markdown.decode(node, context);
    if (!node.name)
      throw new ConversionError("MDX fragments require a custom handler", context.path);

    const props: Record<string, unknown> = Object.create(null);

    for (const attribute of node.attributes) {
      if (attribute.type !== "mdxJsxAttribute")
        throw new ConversionError("MDX spread attributes require a custom handler", context.path);

      props[attribute.name] =
        attribute.value === null || attribute.value === undefined
          ? true
          : typeof attribute.value === "string"
            ? attribute.value
            : staticExpression(attribute.value.value);
    }
    return element(node.name, { ...props }, await context.children(node.children));
  }
};
/**
 * Create a reusable async MDX converter with application-specific defaults.
 * @param options - Default mappings and handlers; per-call maps merge by key and callbacks may be async.
 * @returns String and AST import/export methods. Defaults use an H1 title, unwrap fragments, and omit properties.
 * Custom elements use static JSON properties; executable expressions require custom handlers.
 */
const createMDXConverter = (options?: MDXOptions) => createConverter(mdxAdapter, options);
const converter = createMDXConverter();
/**
 * Export ProseMirror JSON as MDX.
 * @param document - Entry or fragment document. Fragment wrappers are removed by default.
 * @param options - Title/property/fragment mappings and async handlers; imageURL resolves images.
 * @returns Serialized MDX. Omitted metadata and unwrapped fragment boundaries are not recoverable.
 * @throws ConversionError for unsupported content, unresolved images, or invalid mappings; handler errors pass through.
 */
const toMDX = converter.encode;
/**
 * Import MDX as ProseMirror JSON without saving content or uploading assets.
 * @param source - Source text to parse. Custom elements use static JSON properties; executable expressions require custom handlers.
 * @param options - Import mappings and async handlers. imageAssetID must resolve image URLs.
 * @returns An entry document; use document: "fragment" to omit the title and retain the first H1 as body content.
 * @throws ConversionError for unsupported content/mappings; parser and handler errors pass through.
 */
const fromMDX = converter.decode;
/**
 * Export ProseMirror JSON as a MDX AST with separate frontmatter.
 * @param document - Source entry or fragment document.
 * @param options - Export mappings and async handlers, including imageURL for images.
 * @returns The format tree and metadata without string serialization.
 * @throws The same conversion errors as toMDX(), including unsupported frontmatter mappings.
 */
const toMDXAST = converter.toAST;
/**
 * Import a parsed MDX AST and its frontmatter as ProseMirror JSON.
 * @param input - Tree and frontmatter object; use an empty object when metadata is absent.
 * @param options - Import mappings and async handlers, including imageAssetID for images.
 * @returns An entry document by default, or a fragment document when requested.
 * @throws The same conversion errors as fromMDX(), excluding string-parser errors.
 */
const fromMDXAST = converter.fromAST;

export { createMDXConverter, mdxAdapter, toMDX, fromMDX, toMDXAST, fromMDXAST };
export type { MDXOptions, MDXNode };
