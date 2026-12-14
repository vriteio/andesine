import type { ContentNode } from "./types";

const MEMBERSHIP_ID_PATTERN = "ms_[A-Za-z\\d]{1,22}";
/** A code span in comment text; mentions in it are text. */
const CODE_SPAN_PATTERN = /(`[^`]+`)/g;
/** A mention in comment text, `@[ms_...]`. */
const MENTION_PATTERN = new RegExp(`@\\[(${MEMBERSHIP_ID_PATTERN})\\]`, "g");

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

export { CODE_SPAN_PATTERN, getMentionIDs, MEMBERSHIP_ID_PATTERN, MENTION_PATTERN };
