interface Source {
  href: string;
  name: string;
  icon: string;
}
interface Footnote {
  number: number;
  href: string;
}
interface CitedSource extends Source {
  footnotes: Footnote[];
}
interface CitedText {
  /** With each citation as a numbered link, e.g. [[1]](address). */
  text: string;
  /** One for each entry or page, with the footnotes of its sections. */
  sources: CitedSource[];
}

/** E.g. [^ent_...] or [^https://...]; other IDs and paths are left out. */
const CITATION_PATTERN =
  /[ \t]*\[\^((?:[a-z]+_\w|https?:\/\/|\/\.?\w)(?:\[[^[\]\n]*\]|[^\]\n])*)\]/g;

const removeCitations = (text: string): string => text.replace(CITATION_PATTERN, "");
const citeSources = (
  text: string,
  getSource: (target: string) => Source | undefined
): CitedText => {
  const sources = new Map<string, CitedSource>();
  const numbers = new Map<string, number>();
  const cited = text.replace(CITATION_PATTERN, (_citation, target: string) => {
    const source = getSource(target.trim());

    if (!source) return "";

    const [href] = source.href.split("#");
    const number = numbers.get(source.href) ?? numbers.size + 1;
    const citedSource = sources.get(href) ?? { ...source, href, footnotes: [] };

    if (!numbers.has(source.href)) citedSource.footnotes.push({ number, href: source.href });

    numbers.set(source.href, number);
    sources.set(href, citedSource);

    return `[[${number}]](<${source.href}>)`;
  });

  return { text: cited, sources: [...sources.values()] };
};

export { citeSources, removeCitations };
export type { Source };
