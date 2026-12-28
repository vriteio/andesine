const HIDDEN_COLLECTION_NAMES = [".Agent", ".Templates", ".Trash"] as const;

type HiddenCollectionName = (typeof HIDDEN_COLLECTION_NAMES)[number];

const isHiddenCollectionName = (name: string): name is HiddenCollectionName => {
  return (HIDDEN_COLLECTION_NAMES as readonly string[]).includes(name);
};
/** Root built-ins keep the dot in their slug, so they don't take "agent", "templates" or "trash". */
const getHiddenCollectionSlug = (name: string, rootLevel: boolean): string | undefined => {
  if (!rootLevel) return undefined;

  const normalized = name.normalize("NFC").trim().toLowerCase();

  return HIDDEN_COLLECTION_NAMES.find((item) => item.toLowerCase() === normalized)?.toLowerCase();
};
/** Named by the entry's ID, which stays when people rename the entry. */
const getEntryNotePath = (entryID: string): string => `/.Agent/Entries/${entryID}`;

export {
  getEntryNotePath,
  HIDDEN_COLLECTION_NAMES,
  getHiddenCollectionSlug,
  isHiddenCollectionName
};
export type { HiddenCollectionName };
