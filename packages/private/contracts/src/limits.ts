const API_VERSION = "1.0.0";
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
const MAX_BULK_ITEMS = 100;
const MAX_SEARCH_RESULTS = 50;
/** Collections granted to one guest, member, group or invitation at a time. */
const MAX_COLLECTION_GRANTS = 500;
/** Accounts signed in to one browser at a time. */
const MAX_BROWSER_ACCOUNTS = 5;

export {
  API_VERSION,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_BULK_ITEMS,
  MAX_SEARCH_RESULTS,
  MAX_COLLECTION_GRANTS,
  MAX_BROWSER_ACCOUNTS
};
