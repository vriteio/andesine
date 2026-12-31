import { readCodeTitle } from "@andesine/converters";

interface MdastNode {
  type: string;
  name?: string | null;
  value?: string;
  lang?: string | null;
  meta?: string | null;
  attributes?: MdxAttribute[];
  children?: MdastNode[];
}

interface MdxAttribute {
  type: string;
  name: string;
  value?: unknown;
}

interface VisitorContext {
  /** Swaps the node for the given nodes; an empty array removes it. */
  replaceNode(node: MdastNode, content: MdastNode[]): void;
}

/** Returns a node that replaces the visited node. */
type Handler = (node: MdastNode) => MdastNode;

const stringAttribute = (name: string, value: string): MdxAttribute => {
  return {
    type: "mdxJsxAttribute",
    name,
    value
  };
};
const getAttribute = (node: MdastNode, name: string): unknown => {
  return node.attributes?.find((attribute) => attribute.name === name)?.value;
};
const withValues = (node: MdastNode, labels: string[], children: MdastNode[]): MdastNode => {
  if (new Set(labels).size !== labels.length) {
    throw new Error(`<${node.name}> needs a unique label for each tab: ${labels.join(", ")}.`);
  }

  return {
    type: node.type,
    name: node.name,
    attributes: [
      ...(node.attributes ?? []).filter((attribute) => attribute.name !== "values"),
      stringAttribute("values", JSON.stringify(labels))
    ],
    children
  };
};
/** `<Tabs>` children `<Tab label="...">` become the named slots `tab-0`, `tab-1`, and so on. */
const prepareTabs: Handler = (node) => {
  const labels: string[] = [];
  const children = (node.children ?? []).map((child) => {
    if (child.type !== "mdxJsxFlowElement" || child.name !== "Tab") return child;

    const label = getAttribute(child, "label");
    const index = labels.length;

    if (typeof label !== "string" || !label.trim()) {
      throw new Error(`<Tab> ${index + 1} needs a text label, e.g. <Tab label="npm">.`);
    }

    labels.push(label);

    return {
      type: child.type,
      name: child.name,
      attributes: [...(child.attributes ?? []), stringAttribute("slot", `tab-${index}`)],
      children: child.children
    };
  });

  return withValues(node, labels, children);
};
/** `<CodeGroup>` code fences become tabs, labeled by their `title` or language. */
const prepareCodeGroup: Handler = (node) => {
  const blocks = (node.children ?? []).filter((child) => child.type === "code");
  const labels = blocks.map((block) => readCodeTitle(block.meta) ?? block.lang ?? "Code");
  const children = blocks.map((block, index) => {
    return {
      type: "mdxJsxFlowElement",
      name: "div",
      attributes: [stringAttribute("slot", `tab-${index}`)],
      children: [block]
    };
  });

  return withValues(node, labels, children);
};
/** `<Mermaid>` gets the code of its code fence as a prop, before highlighting. */
const prepareMermaid: Handler = (node) => {
  const blocks = (node.children ?? []).filter((child) => child.type === "code");
  const code = blocks.map((block) => block.value).join("\n");

  if (!blocks.length) throw new Error("<Mermaid> needs a code block with Mermaid code.");

  return {
    type: node.type,
    name: node.name,
    attributes: [stringAttribute("code", code)],
    children: []
  };
};
/** The web page shows only human content; agent content is in the Markdown outputs. */
const applyVisibility = (node: MdastNode, context: VisitorContext): void => {
  const audience = getAttribute(node, "for");

  if (audience !== "agents" && audience !== "humans") {
    throw new Error('<Visibility> needs for="agents" or for="humans".');
  }

  context.replaceNode(node, audience === "humans" ? (node.children ?? []) : []);
};
const handlers: Record<string, Handler> = {
  Tabs: prepareTabs,
  CodeGroup: prepareCodeGroup,
  Mermaid: prepareMermaid
};

/** Sätteri plugin that applies `<Visibility>`; runs first, as a plugin doesn't visit nodes it adds. */
const mdxVisibility = {
  name: "andesine-mdx-visibility",
  mdxJsxFlowElement(node: MdastNode, context: VisitorContext): void {
    if (node.name === "Visibility") applyVisibility(node, context);
  }
};
/** Sätteri plugin that prepares the MDX components that need data from their children. */
const mdxComponents = {
  name: "andesine-mdx-components",
  mdxJsxFlowElement(node: MdastNode): MdastNode | void {
    if (node.name) return handlers[node.name]?.(node);
  }
};

export { mdxVisibility, mdxComponents };
