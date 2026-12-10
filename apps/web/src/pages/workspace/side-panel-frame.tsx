import { type ParentComponent } from "solid-js";

interface SidePanelFrameProps {
  /** A CSS width; `0px` collapses the panel. */
  width: string;
}

const DEFAULT_SIDE_PANEL_WIDTH = 248;
const MAX_SIDE_PANEL_WIDTH = 640;

// The side panel's box, to put between or next to its resize handle and the collapsed menu.
const SidePanelFrame: ParentComponent<SidePanelFrameProps> = (props) => (
  <div
    class="relative flex flex-col items-start justify-center overflow-hidden"
    style={{ "width": props.width, "max-width": `${MAX_SIDE_PANEL_WIDTH}px` }}
  >
    <div class="flex h-full w-full flex-col py-2 pl-2 pr-1">{props.children}</div>
  </div>
);

export { DEFAULT_SIDE_PANEL_WIDTH, MAX_SIDE_PANEL_WIDTH, SidePanelFrame };
