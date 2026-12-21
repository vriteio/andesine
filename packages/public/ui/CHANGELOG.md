# Changelog

## 0.12.1

- No changes; released with `@andesine/sdk` 0.19.0.

## 0.12.0

- `createTabIndicator` scrolls only the tab row to the current tab, not the page, so a URL hash
  scroll on page load is no longer cancelled.

## 0.11.0

- No changes; versioned with the other public Andesine packages.

## 0.9.0

- `solid-js` 1.9.18, which uses the fixed `seroval` 1.6.

## 0.8.0

- No changes; versioned with the other public Andesine packages.

## 0.7.0

- No changes; versioned with the other public Andesine packages.

## 0.6.0

- No changes; versioned with the other public Andesine packages.

## 0.4.0

First release. The version follows the other Andesine packages.

- Add the package structure and the `@andesine/ui/solid` export.
- Add `NavigationTree`, `TableOfContents`, `MobileNavigation`, `Breadcrumbs`, and
  `Pagination`.
- Add `Tabs` with shared selection, and `createClipboard`.
- Add `createSearch` and `createListNavigation`.
- Add `createAnswer` for streamed answers with follow-ups and cancellation.
- Add `createPageActions` to copy the page link or its Markdown.
- Add `createSearchPalette`, `createPageScrollbar`, `createScrollEdges`,
  `createScrollMemory`, `createTabIndicator`, `createTableOfContentsGuide`, and
  the match helpers `splitMatches`, `matchesQuery`, and `getMatchPreview`.
- `NavigationTree` saves the expanded groups of each page, reads them before
  hydration, and has `defaultDepth`. Its root has `data-storage-key`, which the
  `@andesine/pages` restore script uses.
