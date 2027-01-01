import { getElementData, getElementSearchText } from "@andesine/document";
import type { EditorInstance } from "@andesine/editor";

interface SearchNavigationTarget {
  assetID?: string;
  entryID: string;
  headingPath: string[];
  query: string;
  snippet: string;
}
interface SearchNavigationState {
  searchTarget?: SearchNavigationTarget;
}
interface SearchTextBlock {
  id?: string;
  /** Texts of a heading and its parents. */
  path?: string[];
  position: number;
  text: string;
}
interface ParentHeading {
  level: number;
  text: string;
}

const HEADING_SEPARATOR = " > ";

const normalizeSearchText = (value: string): string => {
  return value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
};
const getSnippetPhrases = (snippet: string): string[] => {
  const words = normalizeSearchText(snippet).split(" ").filter(Boolean);

  if (words.length < 5) return words.length > 0 ? [words.join(" ")] : [];

  return words.slice(0, -4).map((_, index) => words.slice(index, index + 5).join(" "));
};
const findPhrasePosition = (blocks: SearchTextBlock[], phrases: string[]): number | null => {
  return phrases.reduce<number | null>((match, phrase) => {
    if (match !== null) return match;

    return blocks.find(({ text }) => text.includes(phrase))?.position ?? null;
  }, null);
};
const getHeadingKey = (value: string): string => {
  const key = value
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "");

  return key || value.trim();
};
/** By block ID, or by the heading's text, alone or with its parents. */
const findHeadings = (blocks: SearchTextBlock[], headingPath: string[]): SearchTextBlock[] => {
  const section = headingPath.join(HEADING_SEPARATOR);
  const headingWithID = blocks.find(({ id, path }) => path && id === section);

  if (headingWithID) return [headingWithID];

  // The parents can be outdated, so the last heading alone is the fallback.
  for (const name of [section, headingPath.at(-1)!]) {
    // Exact text first, as e.g. "C++" and "C#" have the same key.
    for (const getKey of [(value: string) => value.trim(), getHeadingKey]) {
      const headings = blocks.filter(({ path }) => {
        return path?.some((_, index) => {
          return getKey(path.slice(index).join(HEADING_SEPARATOR)) === getKey(name);
        });
      });

      if (headings.length > 0) return headings;
    }
  }

  return [];
};
const findHeadingSectionPosition = (
  blocks: SearchTextBlock[],
  headingPath: string[],
  phrases: string[]
): number | null => {
  const headings = findHeadings(blocks, headingPath);

  for (const heading of headings) {
    const sectionBlocks = blocks.slice(blocks.indexOf(heading) + 1);
    const nextHeadingIndex = sectionBlocks.findIndex(({ path }) => path);
    const phrasePosition = findPhrasePosition(
      sectionBlocks.slice(0, nextHeadingIndex < 0 ? undefined : nextHeadingIndex),
      phrases
    );

    if (phrasePosition !== null) return phrasePosition;
  }

  return headings[0]?.position ?? null;
};
const getSearchNavigationTarget = (state: unknown): SearchNavigationTarget | undefined => {
  if (!state || typeof state !== "object" || !("searchTarget" in state)) return;

  const { searchTarget } = state as SearchNavigationState;

  if (!searchTarget || typeof searchTarget.entryID !== "string") return;

  return searchTarget;
};
const decodeSection = (hash: string): string => {
  const section = hash.replace(/^#/, "");

  try {
    return decodeURIComponent(section);
  } catch {
    return section;
  }
};
const getSectionTarget = (entryID: string, hash: string): SearchNavigationTarget | undefined => {
  const section = decodeSection(hash);

  if (!section) return;

  return { entryID, headingPath: section.split(HEADING_SEPARATOR), query: "", snippet: "" };
};
const scrollToSearchTarget = (editor: EditorInstance, target: SearchNavigationTarget): boolean => {
  if (target.assetID) {
    let position: number | undefined;

    editor.state.doc.descendants((node, pos) => {
      if (
        position === undefined &&
        node.type.name === "image" &&
        node.attrs.assetID === target.assetID
      )
        position = pos;
    });
    if (position === undefined) return false;

    const element = editor.view.nodeDOM(position);

    if (!(element instanceof HTMLElement)) return false;

    element.scrollIntoView({ block: "center" });

    return true;
  }

  const query = normalizeSearchText(target.query);
  const phrases = [query, ...getSnippetPhrases(target.snippet)].filter(
    (phrase) => phrase.length > 0
  );
  const textBlocks: SearchTextBlock[] = [];

  let parents: ParentHeading[] = [];

  editor.state.doc.descendants((node, position) => {
    if (node.type.name === "element") {
      textBlocks.push({
        position,
        text: normalizeSearchText(getElementSearchText(getElementData(node.attrs)))
      });

      return;
    }
    if (!node.isTextblock) return;

    const isHeading = node.type.name === "heading";

    if (isHeading) {
      const { level } = node.attrs;

      parents = [
        ...parents.filter((parent) => parent.level < level),
        { level, text: node.textContent }
      ];
    }

    textBlocks.push({
      id: node.attrs.id,
      path: isHeading ? parents.map(({ text }) => text) : undefined,
      position,
      text: normalizeSearchText(node.textContent)
    });
  });

  const firstHeadingIndex = textBlocks.findIndex(({ path }) => path);
  const rootSectionBlocks = textBlocks.slice(
    0,
    firstHeadingIndex < 0 ? undefined : firstHeadingIndex
  );
  const sectionPosition = target.headingPath.length
    ? findHeadingSectionPosition(textBlocks, target.headingPath, phrases)
    : findPhrasePosition(rootSectionBlocks, phrases);
  const position = sectionPosition ?? findPhrasePosition(textBlocks, phrases);

  if (position === null) return false;

  const element = editor.view.nodeDOM(position);

  if (!(element instanceof HTMLElement)) return false;

  const openingTag = element.querySelector<HTMLElement>('[data-element-tag="opening"]');

  if (openingTag) {
    openingTag.dataset.elementSearchMatch = "";
    setTimeout(() => openingTag.removeAttribute("data-element-search-match"), 2500);
  }

  (openingTag || element).scrollIntoView({ behavior: "smooth", block: "center" });

  return true;
};

export { decodeSection, getSearchNavigationTarget, getSectionTarget, scrollToSearchTarget };
export type { SearchNavigationState, SearchNavigationTarget };
