import { Card, DropdownMenu, IconButton, Shortcut } from "@andesine/components";
import type { Editor } from "@tiptap/core";
import { type Component, createEffect, createSignal, For, on, onCleanup, onMount } from "solid-js";
import tippy, { type Instance } from "tippy.js";
import type { EditorGhostText } from "#editor/client-types";
import {
  acceptGhostText,
  dismissGhostText,
  type GhostTextPart,
  holdGhostText,
  isGhostTextShown
} from "#editor/extensions/ghost-text";
import {
  CARD_DURATION,
  getMenuContainer,
  HOVER_HIDE_DELAY,
  HOVER_SHOW_DELAY,
  releaseHoverCard,
  takeHoverCard
} from "#editor/lib";
import { EDITOR_MENU_Z_INDEX } from "#editor/ui/constants";

interface AcceptAction {
  part: GhostTextPart;
  label: string;
  shortcut: string;
}
interface GhostTextMenuProps {
  editor: Editor;
  ghostText?: EditorGhostText;
}

const ACCEPT_ACTIONS: AcceptAction[] = [
  { part: "all", label: "Accept", shortcut: "tab" },
  { part: "word", label: "Next word", shortcut: "$mod+→" }
];

const GhostTextMenu: Component<GhostTextMenuProps> = (props) => {
  const [menuOpened, setMenuOpened] = createSignal(false);

  let popup: Instance | undefined;
  let showTimer: number | undefined;
  let leaveTimer: number | undefined;
  let left = 0;
  let rect = new DOMRect();

  const getTextRect = () => {
    return props.editor.view.dom.querySelector("[data-ghost-text]")?.getBoundingClientRect();
  };
  const cancelShow = () => {
    clearTimeout(showTimer);
    showTimer = undefined;
  };
  const cancelLeave = () => {
    clearTimeout(leaveTimer);
    leaveTimer = undefined;
  };
  const hideNow = () => {
    cancelShow();
    cancelLeave();
    setMenuOpened(false);
    popup?.setProps({ duration: 0 });
    popup?.hide();
    popup?.setProps({ duration: CARD_DURATION });
  };
  const enter = () => {
    cancelLeave();

    if (showTimer || popup?.state.isVisible) return;

    takeHoverCard(hideNow);
    showTimer = window.setTimeout(() => {
      showTimer = undefined;
      if (!isGhostTextShown(props.editor.state)) return;

      left = getTextRect()?.left ?? 0;
      popup?.show();
    }, HOVER_SHOW_DELAY);
  };
  // Delayed, so the pointer can reach the card.
  const leave = () => {
    cancelShow();

    if (menuOpened()) return;

    leaveTimer ??= window.setTimeout(() => {
      leaveTimer = undefined;
      popup?.hide();
    }, HOVER_HIDE_DELAY);
  };
  // The menu took the focus; a press outside can move it.
  const release = () => {
    const { editor } = props;
    const active = document.activeElement;
    const isLost = !active || active === document.body || element.contains(active);

    if (editor.isDestroyed) return;
    if (isLost) editor.view.focus();

    holdGhostText(editor, false);
    if (!element.matches(":hover")) leave();
  };
  const turnOff = () => {
    dismissGhostText(props.editor, props.ghostText);
    props.ghostText?.turnOff();
  };
  const element = (
    <div
      onMouseEnter={cancelLeave}
      onMouseLeave={leave}
      onMouseDown={(event) => event.preventDefault()}
    >
      <Card
        data-menu="ghost-text"
        class="not-prose m-0 flex items-center gap-1 rounded-xl bg-base-0 p-1"
        shade
      >
        <For each={ACCEPT_ACTIONS}>
          {({ part, label, shortcut }) => (
            <button
              type="button"
              class="flex h-6.5 items-center gap-1.5 rounded-lg px-1.5 text-sm font-medium text-base-700 media-mouse:cursor-pointer @hover:bg-gradient-to-r @hover:from-base-500/10 @hover:to-transparent"
              onClick={() => acceptGhostText(props.editor, props.ghostText, part)}
            >
              {label}
              <Shortcut class="opacity-50 font-mono text-[80%]" shortcut={shortcut} />
            </button>
          )}
        </For>
        <DropdownMenu
          title="Text suggestions"
          // In the card, so the pointer can move into it.
          portal={false}
          positioningStrategy="absolute"
          // The right click is for the block menu.
          opensOnContextMenu={false}
          opened={menuOpened()}
          setOpened={setMenuOpened}
          cardProps={{ class: "min-w-36" }}
          items={[
            { type: "header", label: "Text suggestions" },
            { label: "On", icon: "i-lucide:check", selected: true },
            { label: "Off", icon: "i-lucide:x", onClick: turnOff }
          ]}
          trigger={() => (
            <IconButton
              icon="i-lucide:ellipsis"
              variant="ghost"
              text="base"
              size="xs"
              aria-label="Text suggestion options"
            />
          )}
        />
      </Card>
    </div>
  ) as HTMLElement;

  createEffect(
    on(
      menuOpened,
      (opened) => {
        if (opened) holdGhostText(props.editor, true);
        else requestAnimationFrame(release);
      },
      { defer: true }
    )
  );
  onMount(() => {
    const { editor } = props;
    const editorElement = editor.view.dom;
    const handleMouseMove = ({ target, buttons, movementX, movementY }: MouseEvent) => {
      const isOverText = target instanceof Element && target.closest("[data-ghost-text]");

      // Browsers also send it when a suggestion appears under a resting pointer.
      if (!movementX && !movementY) return;

      if (isOverText && !buttons) enter();
      else leave();
    };
    // The text gets a new element each time it changes.
    const updatePopup = () => {
      if (!popup?.state.isVisible) return;

      if (isGhostTextShown(editor.state)) void popup.popperInstance?.update();
      else popup.hide();
    };

    popup = tippy(document.body, {
      animation: "inline-card",
      appendTo: () => getMenuContainer(editorElement),
      content: element,
      duration: CARD_DURATION,
      getReferenceClientRect: () => {
        const { top, height } = getTextRect() ?? rect;

        return (rect = new DOMRect(left, top, 0, height));
      },
      hideOnClick: false,
      interactive: true,
      offset: [0, 6],
      placement: "bottom-start",
      trigger: "manual",
      zIndex: EDITOR_MENU_Z_INDEX.bubbleMenu
    });
    editorElement.addEventListener("mousemove", handleMouseMove);
    editorElement.addEventListener("mouseleave", leave);
    editor.on("transaction", updatePopup);
    onCleanup(() => {
      cancelShow();
      cancelLeave();
      releaseHoverCard(hideNow);
      editorElement.removeEventListener("mousemove", handleMouseMove);
      editorElement.removeEventListener("mouseleave", leave);
      editor.off("transaction", updatePopup);
      popup?.destroy();
    });
  });

  return null;
};

export { GhostTextMenu };
