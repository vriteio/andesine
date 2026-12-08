import type { ContentNode } from "./types";

/** A mention in comment text, `@[ms_...]`. */
const MENTION_PATTERN = /@\[(ms_[A-Za-z\d]{1,22})\]/g;

const getMentionIDs = (document: ContentNode): string[] => {
  const ids = new Set<string>();
  const visit = (node: ContentNode): void => {
    const id = node.attrs?.id;

    if (node.type === "mention" && typeof id === "string") ids.add(id);

    node.content?.forEach(visit);
  };

  visit(document);

  return [...ids];
};

export { getMentionIDs, MENTION_PATTERN };
