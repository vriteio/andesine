import { highlightCode } from "@andesine/editor/highlight-code";
import { type CodeTab } from "./content-blocks";

// Build-time only: highlights code tabs for pages to pass to `CodeTabs`.
const highlightTabs = async (tabs: CodeTab[]): Promise<CodeTab[]> => {
  return Promise.all(
    tabs.map(async (tab) => ({ ...tab, tokens: await highlightCode(tab.code, tab.language) }))
  );
};

export { highlightTabs };
