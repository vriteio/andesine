import type { PromptItem, PromptItems, PromptOption } from "@andesine/editor/prompt";
import { createMemo } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { decodeSection } from "#web/lib/search-navigation";
import { findByName } from "../commands";
import type { Source } from "./citations";

interface NamedItem {
  id: string;
  name: string;
}
interface OptionGroup<Item> {
  group: string;
  icon: string;
  limit: number;
  getParentID?(item: Item): string | null | undefined;
}

const useItemLinks = () => {
  const { content, workspaceID } = useWorkspace();
  const getName = (id: string) => {
    const collection = content.collections.get({ collectionID: id });

    return (content.entries.get({ entryID: id }) ?? collection)?.name;
  };
  const getItem = (id: string): PromptItem => ({
    name: getName(id),
    icon: id.startsWith("ent_") ? "i-lucide:file" : "i-lucide:folder"
  });
  const getLinkID = (href: string): string | undefined => {
    if (!URL.canParse(href)) return;

    const { origin, pathname } = new URL(href);
    const id = pathname.split("/").pop()!;

    return origin === location.origin && /^(?:ent|coll)_/.test(id) ? id : undefined;
  };
  const getLinkItem = (href: string): PromptItem | undefined => {
    const id = getLinkID(href);

    return id ? getItem(id) : undefined;
  };

  const getSource = (target: string): Source | undefined => {
    const isPage = URL.canParse(target);
    const [entryID, ...hash] = target.split("#");
    const entry = content.entries.get({ entryID: (isPage && getLinkID(target)) || entryID });

    if (entry) {
      const isHidden = content.collections.isHidden({ collectionID: entry.collectionID ?? null });

      if (isHidden) return;

      const section = decodeSection(hash.join("#"));

      return {
        href: `${location.origin}/${workspaceID()}/${entry.id}${section && `#${encodeURIComponent(section)}`}`,
        name: entry.name || "Untitled",
        icon: "i-lucide:file"
      };
    }

    if (!isPage) return;

    // The assistant reads the Markdown copy of a docs page.
    const address = target.replace(/(\/\/andesine\.app\/docs\/.*)index\.md$/, "$1");
    const { href, host, origin, pathname, protocol } = new URL(address);

    if (!protocol.startsWith("http") || origin === location.origin) return;

    return { href, name: `${host}${pathname === "/" ? "" : pathname}`, icon: "i-lucide:globe" };
  };

  return { getLinkID, getLinkItem, getName, getSource };
};
const useReferenceSearch = (): PromptItems["search"] => {
  const { content, workspaceID } = useWorkspace();
  const collections = createMemo(() => {
    return content
      .collectionsCollection()
      .find()
      .fetch()
      .filter(({ id }) => {
        const isRoot = !content.collections.get({ collectionID: id });

        return !isRoot && !content.collections.isHidden({ collectionID: id });
      });
  });
  const entries = createMemo(() => content.entries.getVisible());
  const getOptions = <Item extends NamedItem>(
    items: Item[],
    query: string,
    { group, icon, limit, getParentID }: OptionGroup<Item>
  ): PromptOption[] => {
    const found = findByName(items, query, limit);

    return found.map((item) => {
      const isRepeated = found.some(({ id, name }) => id !== item.id && name === item.name);
      const parentID = isRepeated ? getParentID?.(item) : undefined;

      return {
        href: `${location.origin}/${workspaceID()}/${item.id}`,
        name: item.name || "Untitled",
        detail: parentID ? content.collections.get({ collectionID: parentID })?.name : undefined,
        icon,
        group
      };
    });
  };

  return (text) => {
    const query = text.trim();

    if (/^\s/.test(text)) return [];

    return [
      ...getOptions(entries(), query, {
        group: "Entries",
        icon: "i-lucide:file-text",
        limit: 6,
        getParentID: ({ collectionID }) => collectionID
      }),
      ...getOptions(collections(), query, {
        group: "Collections",
        icon: "i-material-symbols:folder-rounded",
        limit: 4,
        getParentID: ({ ancestors }) => ancestors.at(-1)
      }),
      ...getOptions(content.entries.getTemplates(), query, {
        group: "Templates",
        icon: "i-lucide:layout-template",
        limit: 3
      })
    ];
  };
};

export { useItemLinks, useReferenceSearch };
