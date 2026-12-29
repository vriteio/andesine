const EDITOR_MENU_Z_INDEX = {
  dragHandle: 10,
  blockMenu: 20,
  slashMenu: 30,
  bubbleMenu: 40,
  suggestionMenu: 50
} as const;
const BLOCK_CONTROL_HIDE_DELAY = 50;
/** The controls move to another block after it, so they don't jump while the pointer passes by. */
const BLOCK_CONTROL_MOVE_DELAY = 50;
const BLOCK_CONTROL_SIZE = 30;
const BLOCK_CONTROL_VIRTUAL_MARGIN_REM = 10;
const BLOCK_CONTROL_PROXIMITY_RATIO = 0.3;
const LIST_ITEM_TYPES = new Set(["listItem", "taskItem"]);
const STRUCTURE_NODE_TYPES = new Set(["fragment", "property"]);
const EMPTY_BOX_SELECTION = {
  active: false,
  currentX: 0,
  currentY: 0,
  height: 0,
  width: 0,
  x: 0,
  y: 0
};
const MARQUEE_MARGIN = 16;
/** A transaction meta with a block's position: its block menu opens, e.g. on Enter. */
const OPEN_BLOCK_MENU_META = "openBlockMenu";
const MARQUEE_ACTIVATION_THRESHOLD = 10;
const TOUCH_MEDIA_QUERY = "(hover: none) and (pointer: coarse)";
/** Keeps menus away from iOS's selection handles, which take taps around them. */
const TOUCH_MENU_OFFSET = 32;

export {
  EDITOR_MENU_Z_INDEX,
  OPEN_BLOCK_MENU_META,
  BLOCK_CONTROL_HIDE_DELAY,
  BLOCK_CONTROL_MOVE_DELAY,
  BLOCK_CONTROL_SIZE,
  BLOCK_CONTROL_VIRTUAL_MARGIN_REM,
  BLOCK_CONTROL_PROXIMITY_RATIO,
  LIST_ITEM_TYPES,
  STRUCTURE_NODE_TYPES,
  EMPTY_BOX_SELECTION,
  MARQUEE_MARGIN,
  TOUCH_MEDIA_QUERY,
  TOUCH_MENU_OFFSET,
  MARQUEE_ACTIVATION_THRESHOLD
};
