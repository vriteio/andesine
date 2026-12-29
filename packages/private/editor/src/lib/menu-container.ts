const MODAL_SELECTOR = "[data-scope='dialog'][data-part='content'], [data-dropdown-mobile-sheet]";

/** A menu outside the dialog is behind it and closes it. */
const getMenuContainer = (element: Element): Element => {
  return element.closest(MODAL_SELECTOR) ?? document.body;
};

export { getMenuContainer };
