import { type DraftItems, type Edge, getSubtreeIDs, moveItems, readWorkspace } from "./drafts";
import {
  draggable,
  dropTargetForElements,
  monitorForElements
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { setCustomNativeDragPreview } from "@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import {
  attachClosestEdge,
  extractClosestEdge
} from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import { COLLECTION_AUTO_EXPAND_DELAY, getExplorerDragPreviewOffset } from "@andesine/web/landing";
import { type Accessor, createSignal, onCleanup } from "solid-js";

interface DragData extends DraftItems {
  [key: string | symbol]: unknown;
  /** The type of the item the drag started on. */
  type: "entry" | "collection";
  label: string;
}

interface DropItem {
  id: string | null;
  parentID: string | null;
}

interface DropData extends DropItem {
  [key: string | symbol]: unknown;
  type: "entry" | "collection" | "subtree";
}

interface ExplorerItemDnDOptions {
  element: HTMLElement;
  drag: Accessor<DragData | null>;
  drop: Accessor<DropItem | null>;
  // Expands a collection when an item stays over it.
  expand?(): void;
}

const isDragData = (data: Record<string | symbol, unknown>): data is DragData => {
  return (data.type === "entry" || data.type === "collection") && Array.isArray(data.entryIDs);
};
// Next to a sibling of the same type; otherwise, at the end of the target collection.
const getEdge = (source: DragData, target: Record<string | symbol, unknown>): Edge | null => {
  return source.type === target.type ? (extractClosestEdge(target) as Edge | null) : null;
};
// No item goes next to a dragged one, and no collection goes into its own subtree.
const canDrop = (source: DragData, target: DropData): boolean => {
  const draggedIDs = [...source.entryIDs, ...source.collectionIDs];
  const parentID = getEdge(source, target) ? target.parentID : target.id;
  const blockedIDs = getSubtreeIDs(readWorkspace().collections, source.collectionIDs);
  // Row targets are checked without an edge, so their parent is checked too.
  const blockedTarget = [parentID, target.parentID].some((id) => blockedIDs.includes(id ?? ""));

  if (source.type === "collection" && target.type === "entry") return false;

  return !draggedIDs.includes(target.id ?? "") && !blockedTarget;
};
const drop = (source: DragData, target: DropData): void => {
  const edge = getEdge(source, target) ?? undefined;
  const parentID = edge ? target.parentID : target.id;
  const targetID = edge ? (target.id ?? undefined) : undefined;

  moveItems(source, parentID, targetID, edge);
};
// One handler for all drops, so nested targets don't move the item twice.
const monitorExplorerDrops = (): (() => void) => {
  return monitorForElements({
    onDrop: ({ source, location }) => {
      const target = location.current.dropTargets[0]?.data as DropData | undefined;

      if (isDragData(source.data) && target && canDrop(source.data, target)) {
        drop(source.data, target);
      }
    }
  });
};
// The drop line edge and the highlight of the item under the dragged one.
const createExplorerItemDnD = (options: ExplorerItemDnDOptions) => {
  const [edge, setEdge] = createSignal<Edge | null>(null);
  const [draggedOver, setDraggedOver] = createSignal(false);
  let expandTimeout: ReturnType<typeof setTimeout> | undefined;

  const clear = (): void => {
    setEdge(null);
    setDraggedOver(false);
    clearTimeout(expandTimeout);
  };
  const update = (source: Record<string | symbol, unknown>, data: DropData): void => {
    const nextEdge = isDragData(source) ? getEdge(source, data) : null;

    setEdge(nextEdge);
    setDraggedOver(!nextEdge && data.type !== "entry");
  };
  const dropType = (): DropData["type"] => (options.expand ? "collection" : "entry");

  onCleanup(
    combine(
      draggable({
        element: options.element,
        canDrag: () => Boolean(options.drag()),
        getInitialData: () => options.drag() ?? {},
        onGenerateDragPreview({ nativeSetDragImage }) {
          setCustomNativeDragPreview({
            nativeSetDragImage,
            getOffset: getExplorerDragPreviewOffset,
            render({ container }) {
              const element = document.createElement("div");

              Object.assign(element.style, {
                padding: "0.25rem 0.625rem",
                background: "#333",
                color: "#fff",
                borderRadius: "0.375rem",
                fontSize: "0.8125rem",
                whiteSpace: "nowrap"
              });
              element.textContent = options.drag()?.label || "Untitled";
              container.appendChild(element);

              return () => container.removeChild(element);
            }
          });
        }
      }),
      dropTargetForElements({
        element: options.element,
        canDrop: ({ source }) => {
          const target = options.drop();

          if (!target || !isDragData(source.data)) return false;

          return canDrop(source.data, { ...target, type: dropType() });
        },
        getData: ({ input }) => {
          return attachClosestEdge(
            { ...options.drop(), type: dropType() },
            { element: options.element, input, allowedEdges: ["top", "bottom"] }
          );
        },
        onDragEnter: ({ source, self }) => {
          update(source.data, self.data as DropData);
          if (options.expand) {
            expandTimeout = setTimeout(options.expand, COLLECTION_AUTO_EXPAND_DELAY);
          }
        },
        onDrag: ({ source, self }) => update(source.data, self.data as DropData),
        onDragLeave: clear,
        onDrop: clear
      })
    )
  );

  return { edge, draggedOver };
};
// Dropping in a collection's subtree, or in the root, puts the item at its end.
const createSubtreeDnD = (element: HTMLElement, id: string | null): Accessor<boolean> => {
  const [draggedOver, setDraggedOver] = createSignal(false);
  const data: DropData = { type: "subtree", id, parentID: id };

  onCleanup(
    dropTargetForElements({
      element,
      canDrop: ({ source }) => isDragData(source.data) && canDrop(source.data, data),
      getData: () => data,
      onDrag: ({ location }) => {
        const target = location.current.dropTargets[0]?.data;

        setDraggedOver(target?.type === "subtree" && target.id === id);
      },
      onDragLeave: () => setDraggedOver(false),
      onDrop: () => setDraggedOver(false)
    })
  );

  return draggedOver;
};

export {
  createExplorerItemDnD,
  createSubtreeDnD,
  monitorExplorerDrops,
  type DragData,
  type DropItem
};
