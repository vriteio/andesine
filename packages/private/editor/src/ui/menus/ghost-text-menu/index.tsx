import { Card, DropdownMenu, IconButton, Shortcut } from "@andesine/components";
import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import {
  type Component,
  createEffect,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show
} from "solid-js";
import tippy, { type Instance } from "tippy.js";
import type { EditorGhostText, EditorPrompt } from "#editor/client-types";
import {
  acceptGhostText,
  dismissGhostText,
  holdGhostText,
  isGhostTextShown
} from "#editor/extensions/ghost-text";
import { getPromptGhost, type PromptGhost } from "#editor/extensions/placeholder";
import {
  CARD_DURATION,
  getMenuContainer,
  HOVER_HIDE_DELAY,
  HOVER_SHOW_DELAY,
  releaseHoverCard,
  takeHoverCard
} from "#editor/lib";
import { trackAcceptSwipe } from "#editor/lib/accept-swipe";
import { EDITOR_MENU_Z_INDEX } from "#editor/ui/constants";

interface CardAction {
  label: string;
  shortcut?: string;
  run(): void;
}
interface GhostTextMenuProps {
  editor: Editor;
  ghostText?: EditorGhostText;
  prompt?: EditorPrompt;
}

type ShownKind = "suggestion" | PromptGhost["kind"];

const GhostTextMenu: Component<GhostTextMenuProps> = (props) => {
  const [menuOpened, setMenuOpened] = createSignal(false);
  const [shownKind, setShownKind] = createSignal<ShownKind>("suggestion");

  let popup: Instance | undefined;
  let showTimer: number | undefined;
  let leaveTimer: number | undefined;
  let left = 0;
  let rect = new DOMRect();

  const getText = () => props.editor.view.dom.querySelector<HTMLElement>("[data-ghost-text]");
  const getTextRect = () => getText()?.getBoundingClientRect();
  const getShown = (): ShownKind | undefined => {
    const { editor, prompt } = props;

    if (isGhostTextShown(editor.state)) return "suggestion";

    return getPromptGhost(editor, editor.state, prompt)?.kind;
  };
  const acceptMenuItem = () => {
    const { editor, prompt } = props;
    const ghost = getPromptGhost(editor, editor.state, prompt);

    if (ghost?.kind === "menuItem") editor.view.dispatch(editor.state.tr.insertText(ghost.text));
  };
  const actions = (): CardAction[] => {
    const kind = shownKind();

    if (kind === "suggestion") {
      return [
        {
          label: "Accept",
          shortcut: "tab",
          run: () => acceptGhostText(props.editor, props.ghostText, "all")
        },
        {
          label: "Next word",
          shortcut: "$mod+→",
          run: () => acceptGhostText(props.editor, props.ghostText, "word")
        }
      ];
    }

    const skip = { label: "Skip", run: () => props.prompt?.onSkip() };
    const skipAll = { label: "Skip onboarding", run: () => props.prompt?.onSkipOnboarding() };

    if (kind === "hint") return [skip, skipAll];

    if (kind === "menuItem") {
      return [{ label: "Accept", shortcut: "tab", run: acceptMenuItem }, skip, skipAll];
    }

    return [{ ...skip, shortcut: "esc" }, skipAll];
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

      const kind = getShown();

      if (!kind) return;

      setShownKind(kind);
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
        <For each={actions()}>
          {({ label, shortcut, run }) => (
            <button
              type="button"
              class="flex h-6.5 items-center gap-1.5 rounded-lg px-1.5 text-sm font-medium text-base-700 media-mouse:cursor-pointer @hover:bg-gradient-to-r @hover:from-base-500/10 @hover:to-transparent"
              onClick={run}
            >
              {label}
              <Show when={shortcut}>
                <Shortcut
                  class="opacity-50 font-mono text-[80%] max-md:hidden"
                  shortcut={shortcut!}
                />
              </Show>
            </button>
          )}
        </For>
        <Show when={shownKind() === "suggestion"}>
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
        </Show>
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
    // By position, as prompts let the pointer through.
    const isOverText = ({ clientX, clientY }: MouseEvent) => {
      const rects = getShown() ? [...(getText()?.getClientRects() ?? [])] : [];

      return rects.some(({ left, right, top, bottom }) => {
        return clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
      });
    };
    const handleMouseMove = (event: MouseEvent) => {
      // Browsers also send it when a suggestion appears under a resting pointer.
      if (!event.movementX && !event.movementY) return;

      if (!event.buttons && isOverText(event)) enter();
      else leave();
    };
    // Touch has no hover, so a tap on the text opens the card.
    const handleClick = (event: MouseEvent) => {
      const isTouch = !window.matchMedia("(hover: hover)").matches;

      if (isTouch && isOverText(event)) enter();
    };
    // The text gets a new element each time it changes.
    const updatePopup = ({ transaction }: { transaction: Transaction }) => {
      if (!popup?.state.isVisible) return;

      const kind = getShown();
      // Prompts follow the cursor to other lines, away from the pointer.
      const isMoved = kind !== "suggestion" && transaction.selectionSet;

      if (kind === shownKind() && !isMoved) void popup.popperInstance?.update();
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
    editorElement.addEventListener("click", handleClick);
    editor.on("transaction", updatePopup);
    onCleanup(
      trackAcceptSwipe(editorElement, {
        getText: () => (isGhostTextShown(editor.state) ? getText() : null),
        accept: () => acceptGhostText(editor, props.ghostText, "all")
      })
    );
    onCleanup(() => {
      cancelShow();
      cancelLeave();
      releaseHoverCard(hideNow);
      editorElement.removeEventListener("mousemove", handleMouseMove);
      editorElement.removeEventListener("mouseleave", leave);
      editorElement.removeEventListener("click", handleClick);
      editor.off("transaction", updatePopup);
      popup?.destroy();
    });
  });

  return null;
};

export { GhostTextMenu };
