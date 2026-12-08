import type { JSONContent } from "@tiptap/core";
import type { EditorDiffChange } from "../../client-types";
import { getComparableIdentity } from "./identity";

interface VersionDiffContent {
  attributes?: EditorDiffChange["attributes"];
  attrs?: Record<string, unknown>;
  content?: VersionDiffContent[];
  diff?: EditorDiffChange["type"];
  marks?: JSONContent["marks"];
  text?: string;
  type?: string;
}
interface VersionDiffContentMerge {
  current: VersionDiffContent[];
  inline: VersionDiffContent[];
  previous: VersionDiffContent[];
}
interface IndexPair {
  current: number;
  previous: number;
}

interface InlineToken {
  identity: string;
  node: JSONContent;
  textIdentity: string;
}

const MAX_DIFF_MATRIX_SIZE = 100_000;
const SHORT_RUN_RATIO = 4;
const MIN_INLINE_SIMILARITY = 0.5;
// Short texts always diff inline, as their struck words stay readable, e.g. a table cell.
const SHORT_TEXT_LENGTH = 60;
const REMOVED_ID_PREFIX = "version-diff-previous:";

const createContentMerge = (): VersionDiffContentMerge => ({
  current: [],
  inline: [],
  previous: []
});
const cloneNode = (
  node: JSONContent,
  diff?: EditorDiffChange["type"],
  namespaceIDs = false
): VersionDiffContent => {
  const attrs = node.attrs ? { ...node.attrs } : undefined;

  if (namespaceIDs && typeof attrs?.id === "string") {
    attrs.id = `${REMOVED_ID_PREFIX}${attrs.id}`;
  }

  return {
    attrs,
    content: node.content?.map((child) => cloneNode(child, undefined, namespaceIDs)),
    diff,
    marks: node.marks?.map((mark) => ({
      ...mark,
      attrs: mark.attrs ? { ...mark.attrs } : undefined
    })),
    text: node.text,
    type: node.type
  };
};
const getInlineTokens = (content: JSONContent[] = []) => {
  const tokens: InlineToken[] = [];

  for (const node of content) {
    if (node.type !== "text" || !node.text) {
      const identity = getComparableIdentity(node);

      tokens.push({ identity, node, textIdentity: identity });
      continue;
    }

    const parts = node.text.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]+/gu) ?? [];

    for (const text of parts) {
      const tokenNode = { ...node, text };

      tokens.push({
        identity: getComparableIdentity(tokenNode),
        node: tokenNode,
        textIdentity: text
      });
    }
  }

  return tokens;
};
const getFallbackPairs = (
  previous: InlineToken[],
  current: InlineToken[],
  identity: keyof Pick<InlineToken, "identity" | "textIdentity">
) => {
  const pairs: IndexPair[] = [];
  let prefix = 0;
  let suffix = 0;

  while (
    prefix < previous.length &&
    prefix < current.length &&
    previous[prefix][identity] === current[prefix][identity]
  ) {
    pairs.push({ current: prefix, previous: prefix });
    prefix += 1;
  }

  while (
    suffix < previous.length - prefix &&
    suffix < current.length - prefix &&
    previous[previous.length - suffix - 1][identity] ===
      current[current.length - suffix - 1][identity]
  ) {
    suffix += 1;
  }

  for (let index = suffix; index > 0; index -= 1) {
    pairs.push({
      current: current.length - index,
      previous: previous.length - index
    });
  }

  return pairs;
};
const getStablePairs = (
  previous: InlineToken[],
  current: InlineToken[],
  identity: keyof Pick<InlineToken, "identity" | "textIdentity"> = "identity"
) => {
  if (previous.length * current.length > MAX_DIFF_MATRIX_SIZE) {
    return getFallbackPairs(previous, current, identity);
  }

  const lengths = Array.from(
    { length: previous.length + 1 },
    () => new Uint32Array(current.length + 1)
  );

  for (let previousIndex = previous.length - 1; previousIndex >= 0; previousIndex -= 1) {
    for (let currentIndex = current.length - 1; currentIndex >= 0; currentIndex -= 1) {
      lengths[previousIndex][currentIndex] =
        previous[previousIndex][identity] === current[currentIndex][identity]
          ? lengths[previousIndex + 1][currentIndex + 1] + 1
          : Math.max(
              lengths[previousIndex + 1][currentIndex],
              lengths[previousIndex][currentIndex + 1]
            );
    }
  }

  const pairs: IndexPair[] = [];
  let previousIndex = 0;
  let currentIndex = 0;

  while (previousIndex < previous.length && currentIndex < current.length) {
    if (previous[previousIndex][identity] === current[currentIndex][identity]) {
      pairs.push({ current: currentIndex, previous: previousIndex });
      previousIndex += 1;
      currentIndex += 1;
    } else if (
      lengths[previousIndex + 1][currentIndex] >= lengths[previousIndex][currentIndex + 1]
    ) {
      previousIndex += 1;
    } else {
      currentIndex += 1;
    }
  }

  return pairs;
};
const appendInlineNode = (content: VersionDiffContent[], node: VersionDiffContent) => {
  const previous = content.at(-1);
  const sameTextRun =
    previous?.type === "text" &&
    node.type === "text" &&
    previous.diff === node.diff &&
    JSON.stringify(previous.attrs) === JSON.stringify(node.attrs) &&
    JSON.stringify(previous.marks) === JSON.stringify(node.marks);

  if (sameTextRun) {
    previous.text = `${previous.text ?? ""}${node.text ?? ""}`;
  } else {
    content.push(node);
  }
};
const appendToken = (
  content: VersionDiffContent[],
  token: InlineToken,
  diff?: EditorDiffChange["type"]
) => {
  appendInlineNode(content, cloneNode(token.node, diff));
};
const getTokenLength = (token: InlineToken) => {
  return token.node.text === undefined ? 1 : token.node.text.replace(/\s/g, "").length;
};
/** Text runs much shorter than the changes around them, e.g. a space or "a", split changes apart. */
const dropShortRuns = (pairs: IndexPair[], previous: InlineToken[], current: InlineToken[]) => {
  const start = { current: -1, previous: -1 };
  const end = { current: current.length, previous: previous.length };
  const getLength = (tokens: InlineToken[], from: number, to: number) => {
    return tokens.slice(from, to).reduce((length, token) => length + getTokenLength(token), 0);
  };
  const getChangeLength = (from: IndexPair, to: IndexPair) => {
    return Math.max(
      getLength(previous, from.previous + 1, to.previous),
      getLength(current, from.current + 1, to.current)
    );
  };

  let runs: IndexPair[][] = [];
  let kept: IndexPair[][] = [];

  for (const pair of pairs) {
    const run = runs.at(-1);
    const last = run?.at(-1);
    const isConsecutive =
      last && pair.previous === last.previous + 1 && pair.current === last.current + 1;

    if (run && isConsecutive) run.push(pair);
    else runs.push([pair]);
  }

  // Dropping a run makes the changes around it longer, so repeat until nothing changes.
  while (true) {
    kept = [];

    for (const [index, run] of runs.entries()) {
      const first = run[0];
      const last = run.at(-1)!;
      const before = getChangeLength(kept.at(-1)?.at(-1) ?? start, first);
      const after = getChangeLength(last, runs[index + 1]?.[0] ?? end);
      const length = getLength(current, first.current, last.current + 1);
      const isText = run.every((pair) => current[pair.current].node.type === "text");
      const isBetweenChanges = before > 0 && after > 0;
      const isShort =
        isText && isBetweenChanges && length * SHORT_RUN_RATIO <= Math.min(before, after);

      if (!isShort) kept.push(run);
    }

    if (kept.length === runs.length) return kept.flat();

    runs = kept;
  }
};
const mergeInlineContent = (
  previousContent: JSONContent[] = [],
  currentContent: JSONContent[] = []
) => {
  const previous = getInlineTokens(previousContent);
  const current = getInlineTokens(currentContent);
  const pairs = dropShortRuns(getStablePairs(previous, current), previous, current);
  const textPairs = getStablePairs(previous, current, "textIdentity");
  const result = createContentMerge();
  const previousLength = previous.reduce((length, token) => length + getTokenLength(token), 0);
  const currentLength = current.reduce((length, token) => length + getTokenLength(token), 0);
  const matchedLength = textPairs.reduce((length, pair) => {
    return length + getTokenLength(current[pair.current]);
  }, 0);
  // Share of the shorter text kept, so a short text with an addition still diffs inline.
  const kept = matchedLength / Math.max(Math.min(previousLength, currentLength), 1);
  const isInline =
    Math.max(previousLength, currentLength) <= SHORT_TEXT_LENGTH || kept >= MIN_INLINE_SIMILARITY;
  let previousIndex = 0;
  let currentIndex = 0;

  for (const pair of [...pairs, { current: current.length, previous: previous.length }]) {
    while (previousIndex < pair.previous) {
      appendToken(result.inline, previous[previousIndex], "removed");
      appendToken(result.previous, previous[previousIndex], "removed");
      previousIndex += 1;
    }

    while (currentIndex < pair.current) {
      appendToken(result.inline, current[currentIndex], "added");
      appendToken(result.current, current[currentIndex], "added");
      currentIndex += 1;
    }

    if (previousIndex < previous.length && currentIndex < current.length) {
      appendToken(result.inline, current[currentIndex]);
      appendToken(result.previous, previous[previousIndex]);
      appendToken(result.current, current[currentIndex]);
      previousIndex += 1;
      currentIndex += 1;
    }
  }

  return { ...result, isInline };
};

export { cloneNode, createContentMerge, mergeInlineContent };
export type { VersionDiffContent, VersionDiffContentMerge };
