import { type Accessor, createMemo } from "solid-js";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import type { Entry } from "#web/lib/api";
import type { currentSearchQuery } from "#web/lib/data";
import { findByName } from "../commands";

type EntryResult = Pick<
  Awaited<ReturnType<typeof currentSearchQuery>>["results"][number],
  "entryID" | "headingPath" | "snippet" | "title"
>;

const MAX_TITLE_MATCHES = 5;
const getTitleMatches = (entries: Entry[], query: string): EntryResult[] => {
  if (!query) return [];

  return findByName(entries, query, MAX_TITLE_MATCHES).map(({ id, name }) => ({
    entryID: id,
    title: name,
    headingPath: [],
    snippet: ""
  }));
};
/** Title matches stay first when results arrive, so the list doesn't jump. */
const mergeResults = (titleMatches: EntryResult[], found: EntryResult[]): EntryResult[] => {
  const foundByID = new Map(found.map((result) => [result.entryID, result]));
  const matchedIDs = new Set(titleMatches.map(({ entryID }) => entryID));

  return [
    ...titleMatches.map((match) => foundByID.get(match.entryID) ?? match),
    ...found.filter(({ entryID }) => !matchedIDs.has(entryID))
  ];
};
const useTitleMatches = (query: Accessor<string>) => {
  const palette = usePalette();
  const { content } = useWorkspace();
  const entries = createMemo((current: Entry[]) => {
    if (!palette.opened()) return current;

    return content
      .entriesCollection()
      .find()
      .fetch()
      .filter(({ collectionID }) => {
        return !content.collections.isHidden({ collectionID: collectionID ?? null });
      });
  }, []);

  return createMemo(() => getTitleMatches(entries(), query()));
};

export { mergeResults, useTitleMatches };
export type { EntryResult };
