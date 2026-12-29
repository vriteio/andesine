interface Source {
  href: string;
  name: string;
  icon: string;
}
interface CitedText {
  /** With each citation as a numbered link, e.g. [[1]](address). */
  text: string;
  sources: Source[];
}

/** E.g. [^ent_...] or [^https://...]; other IDs and paths are left out. */
const CITATION_PATTERN =
  /[ \t]*\[\^((?:[a-z]+_\w|https?:\/\/|\/\.?\w)(?:\[[^[\]\n]*\]|[^\]\n])*)\]/g;

const removeCitations = (text: string): string => text.replace(CITATION_PATTERN, "");
const citeSources = (
  text: string,
  getSource: (target: string) => Source | undefined
): CitedText => {
  const sources: Source[] = [];
  const cited = text.replace(CITATION_PATTERN, (_citation, target: string) => {
    const source = getSource(target.trim());

    if (!source) return "";

    let index = sources.findIndex(({ href }) => href === source.href);

    if (index < 0) index = sources.push(source) - 1;

    return `[[${index + 1}]](<${source.href}>)`;
  });

  return { text: cited, sources };
};

export { citeSources, removeCitations };
export type { Source };
