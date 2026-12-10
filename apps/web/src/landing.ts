// App modules the landing page reuses. They must not import `#web/*`, app contexts, the router or the API client.
export { MenuSection } from "./components/menu-section";
export { createNotifier, NotificationStack } from "./context/notifications";
export type { NotificationData } from "./context/notifications";
export { getPasskeyErrorMessage } from "./lib/validation/passkey-error";
export { validateEmail } from "./lib/validation/validate";
export { VerticalResizeHandle } from "./pages/workspace/vertical-resize-handle";
export { DEFAULT_SIDE_PANEL_WIDTH, SidePanelFrame } from "./pages/workspace/side-panel-frame";
export { MobilePanelSheet } from "./pages/workspace/mobile-panel-sheet";
export {
  EDITOR_CONTENT_PADDING,
  EditorContentSkeleton
} from "./pages/workspace/editor/editor-pane-states";
export { HelpPanel } from "./pages/workspace/side-panel/help";
export {
  COLLECTION_AUTO_EXPAND_DELAY,
  EXPLORER_GESTURE_PROPS,
  getExplorerDragPreviewOffset
} from "./pages/workspace/side-panel/explorer/explorer-dnd";
export {
  ExplorerDropHighlight,
  ExplorerIconBadge,
  ExplorerItemIcon,
  ExplorerItemMenu,
  ExplorerItemRow,
  ExplorerOpenedIndicator
} from "./pages/workspace/side-panel/explorer/explorer-item-parts";
export { useExplorerItemSwipe } from "./pages/workspace/side-panel/explorer/use-explorer-item-swipe";
