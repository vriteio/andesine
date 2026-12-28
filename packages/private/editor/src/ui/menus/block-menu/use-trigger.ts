import type { Editor, EditorEvents } from "@tiptap/core";
import { debounce } from "@solid-primitives/scheduled";
import { createEffect, createSignal, onCleanup } from "solid-js";
import {
  getBlockControlAnchorRect,
  getBlockControlTargetAtY,
  getBlockSelectionTopTarget,
  getCachedElementRect,
  getEditorScrollContainer,
  isPointInBlockControlArea,
  isTargetInBlockSelection,
  keepsViewChildTarget,
  registerSelectionControlHiding,
  type BlockControlTarget
} from "#editor/ui/block-control-targeting";
import { createBlockControlMove } from "#editor/ui/block-control-move";
import { BLOCK_CONTROL_HIDE_DELAY, BLOCK_CONTROL_SIZE } from "#editor/ui/constants";

interface TriggerOptions {
  editor(): Editor | null;
  triggerAvailable(): boolean;
  setTriggerAvailable(available: boolean): void;
  /** While the menu or a block action's menu is open, the trigger stays in place. */
  triggerPinned(): boolean;
  contextMenuMode(): boolean;
}

/** Places the menu's trigger beside the block under the pointer. */
const useTrigger = (options: TriggerOptions) => {
  const [currentNodePos, setCurrentNodePos] = createSignal(-1);
  const [coords, setCoords] = createSignal({ top: -10000, left: -10000 });
  const [hoverAreaHeight, setHoverAreaHeight] = createSignal(0);
  // Moves the trigger below a comment button on its line.
  const [commentOffset, setCommentOffset] = createSignal(0);
  const [blockLayoutVersion, setBlockLayoutVersion] = createSignal(0);
  const [hoverAreaInert, setHoverAreaInert] = createSignal(false);

  createEffect(() => {
    const editor = options.editor();

    if (!editor) {
      options.setTriggerAvailable(false);
      return;
    }

    const hideTrigger = debounce(() => {
      if (!options.triggerPinned()) options.setTriggerAvailable(false);
    }, BLOCK_CONTROL_HIDE_DELAY);
    const showTrigger = (target: BlockControlTarget) => {
      const scrollContainer = getEditorScrollContainer(editor);

      if (!scrollContainer) {
        hideTrigger();
        return;
      }

      const blockRect = getCachedElementRect(editor, target.dom);
      const referenceRect = getBlockControlAnchorRect(editor, target);
      const scrollContainerRect = getCachedElementRect(editor, scrollContainer);
      const menuLeft = referenceRect.right + 8;
      const toY = (y: number) => y - scrollContainerRect.top + scrollContainer.scrollTop;
      const top = toY(referenceRect.top) + (referenceRect.height - BLOCK_CONTROL_SIZE) / 2;
      const commentButton = [...scrollContainer.querySelectorAll("[data-comment-button]")]
        .map((button) => button.getBoundingClientRect())
        .find((rect) => Math.abs(toY(rect.top) - top) < BLOCK_CONTROL_SIZE);

      const triggerTop = commentButton ? toY(commentButton.bottom) + 4 : top;

      currentTarget = target;
      setCurrentNodePos(target.pos);
      setCommentOffset(triggerTop - top);
      setCoords({
        top: triggerTop,
        left: menuLeft - scrollContainerRect.left + scrollContainer.scrollLeft
      });
      setHoverAreaHeight(blockRect.height);
      setHoverAreaInert(["codeBlock", "table"].includes(target.node.type.name));
      hideTrigger.clear();
      options.setTriggerAvailable(true);
    };
    const moveTrigger = createBlockControlMove(showTrigger);

    let currentTarget: BlockControlTarget | null = null;
    let previousX = 0;

    const updatePosition = (event: PointerEvent) => {
      const pointer = { x: event.clientX, y: event.clientY, previousX };

      previousX = event.clientX;

      if (options.triggerPinned() && !options.contextMenuMode()) return;

      // Also over the safe area from a comment button.
      const isOverTrigger =
        options.triggerAvailable() &&
        event.target instanceof Element &&
        event.target.closest("[data-block-menu-trigger]");

      if (isOverTrigger) {
        hideTrigger.clear();
        moveTrigger.clear();
        return;
      }

      // Threads beside a line take the trigger's place.
      const isOverComments =
        event.target instanceof Element &&
        event.target.closest("[data-comment-thread-card], [data-comment-popover]");

      if (isOverComments) {
        moveTrigger.clear();
        hideTrigger();
        return;
      }

      // The current view child keeps the trigger while the pointer goes out to it.
      if (
        options.triggerAvailable() &&
        keepsViewChildTarget(editor, currentTarget, pointer, "right")
      ) {
        hideTrigger.clear();
        moveTrigger.clear();
        return;
      }

      try {
        const pointerTarget = getBlockControlTargetAtY(editor, event.clientY, {
          listItemSpecific: false,
          x: event.clientX
        });
        const selectionTarget = getBlockSelectionTopTarget(editor);
        const target =
          pointerTarget && selectionTarget && isTargetInBlockSelection(editor, pointerTarget)
            ? selectionTarget
            : pointerTarget;
        // Only show the trigger when the pointer is over a block area
        if (
          !pointerTarget ||
          !target ||
          !isPointInBlockControlArea(editor, pointerTarget, {
            x: event.clientX,
            y: event.clientY,
            side: "right"
          })
        ) {
          moveTrigger.clear();
          hideTrigger();
          return;
        }

        const isMove = options.triggerAvailable() && currentTarget?.pos !== target.pos;

        hideTrigger.clear();

        if (isMove) {
          moveTrigger(target);
          return;
        }

        moveTrigger.clear();
        showTrigger(target);
      } catch {
        moveTrigger.clear();
        hideTrigger();
      }
    };
    const handlePointerLeave = () => {
      // Opened dropdown forces the trigger to remain visible
      if (!options.triggerPinned()) {
        moveTrigger.clear();
        hideTrigger();
      }
    };
    const updateBlockLayout = () => setBlockLayoutVersion((version) => version + 1);
    const updateNodePos = ({ transaction, appendedTransactions }: EditorEvents["transaction"]) => {
      const pos = [transaction, ...appendedTransactions].reduce((current, { mapping }) => {
        const mapped = mapping.mapResult(current);

        return current < 0 || mapped.deleted ? -1 : mapped.pos;
      }, currentNodePos());

      setCurrentNodePos(pos);
    };
    const updateDocLayout = (event: EditorEvents["transaction"]) => {
      updateNodePos(event);

      if (event.transaction.docChanged) requestAnimationFrame(updateBlockLayout);
    };
    const scrollContainer = getEditorScrollContainer(editor);
    const unregisterSelectionHandler = registerSelectionControlHiding(editor, () => {
      hideTrigger.clear();
      moveTrigger.clear();
      options.setTriggerAvailable(false);
    });

    // `editor.view` is gone once the editor is destroyed.
    const editorDOM = editor.view.dom;

    scrollContainer?.addEventListener("pointermove", updatePosition);
    scrollContainer?.addEventListener("pointerleave", handlePointerLeave);
    editorDOM.addEventListener("scroll", updateBlockLayout, true);
    editor.on("transaction", updateDocLayout);
    onCleanup(() => {
      hideTrigger.clear();
      moveTrigger.clear();
      scrollContainer?.removeEventListener("pointermove", updatePosition);
      scrollContainer?.removeEventListener("pointerleave", handlePointerLeave);
      editorDOM.removeEventListener("scroll", updateBlockLayout, true);
      editor.off("transaction", updateDocLayout);
      unregisterSelectionHandler();
    });
  });

  return {
    currentNodePos,
    coords,
    hoverAreaHeight,
    commentOffset,
    blockLayoutVersion,
    hoverAreaInert
  };
};

export { useTrigger };
