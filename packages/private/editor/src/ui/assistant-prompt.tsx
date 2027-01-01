import { Dropdown } from "@andesine/components";
import { createMediaQuery } from "@solid-primitives/media";
import type { Editor } from "@tiptap/core";
import {
  type Accessor,
  type Component,
  createEffect,
  createSignal,
  onCleanup,
  Show,
  untrack
} from "solid-js";
import { Dynamic, Portal } from "solid-js/web";
import type { EditorAssistant } from "#editor/client-types";
import { clearAssistantTarget, getAssistantTargetElement } from "#editor/extensions";
import { getEditorScrollContainer } from "#editor/ui/block-control-targeting";
import { EDITOR_MENU_Z_INDEX } from "#editor/ui/constants";

interface PromptPlace {
  left: number;
  top: number;
  width: number;
}
interface AssistantPromptProps {
  editor: Editor;
  assistant?: EditorAssistant;
  menuContainerRef: Accessor<HTMLElement | null>;
}

const TARGET_SPACE = 8;

const measurePlace = ({ view }: Editor, scrollContainer: HTMLElement): PromptPlace | null => {
  const target = getAssistantTargetElement(view);

  if (!target) return null;

  const container = scrollContainer.getBoundingClientRect();
  const content = view.dom.getBoundingClientRect();
  const { bottom } = target.getBoundingClientRect();

  return {
    left: content.left - container.left + scrollContainer.scrollLeft,
    top: bottom - container.top + scrollContainer.scrollTop + TARGET_SPACE,
    width: content.width
  };
};
/** Not in the text, so changes keep its focus. */
const AssistantPrompt: Component<AssistantPromptProps> = (props) => {
  const md = createMediaQuery("(min-width: 768px)");
  const [place, setPlace] = createSignal<PromptPlace | null>(null);
  const [sheetOpened, setSheetOpened] = createSignal(false);
  const close = () => {
    props.assistant?.close();
    props.editor.commands.focus(undefined, { scrollIntoView: false });
  };
  const followSize = (element: HTMLElement) => {
    const observer = new ResizeObserver(() => {
      if (element.contains(document.activeElement)) element.scrollIntoView({ block: "nearest" });
    });

    observer.observe(element);
    onCleanup(() => observer.disconnect());
  };

  createEffect(() => {
    const { editor } = props;
    const scrollContainer = getEditorScrollContainer(editor);

    if (!props.assistant?.opened || !scrollContainer) return;

    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Stays in place once its text is gone.
        setPlace((current) => measurePlace(editor, scrollContainer) ?? current);
      });
    };
    const preventMenu = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const observer = new ResizeObserver(update);
    // `editor.view` is gone once the editor is destroyed.
    const editorDOM = editor.view.dom;

    let frame = 0;

    update();
    editor.on("transaction", update);
    editorDOM.addEventListener("contextmenu", preventMenu, true);
    observer.observe(editorDOM);
    observer.observe(scrollContainer);
    onCleanup(() => {
      cancelAnimationFrame(frame);
      editor.off("transaction", update);
      editorDOM.removeEventListener("contextmenu", preventMenu, true);
      observer.disconnect();
      setPlace(null);
      if (!editor.isDestroyed) clearAssistantTarget(editor);
    });
  });
  createEffect(() => {
    if (md() || !props.assistant?.opened) {
      setSheetOpened(false);

      return;
    }

    // Once the menu it opens from starts to close, as that closes all open sheets.
    const timeout = setTimeout(() => setSheetOpened(true));

    onCleanup(() => clearTimeout(timeout));
  });
  onCleanup(() => props.assistant?.close());

  return (
    <Show
      when={md()}
      fallback={
        <Dropdown
          title={props.assistant?.name}
          class="absolute"
          anchorPoint={{ x: 0, y: 0 }}
          opensOnContextMenu={false}
          mobileSheetDragFromContent={false}
          opened={sheetOpened()}
          setOpened={(opened) => {
            if (!opened && untrack(sheetOpened)) close();
          }}
          cardProps={{ style: { "min-height": "60dvh" } }}
          portal
        >
          <Dynamic component={props.assistant?.prompt} />
        </Dropdown>
      }
    >
      <Show when={props.menuContainerRef()}>
        {(menuContainer) => (
          <Portal mount={menuContainer()}>
            <Show when={place() && props.assistant}>
              {(assistant) => (
                <div
                  ref={followSize}
                  role="dialog"
                  aria-label={assistant().name}
                  data-menu
                  class="absolute scroll-mt-4 pb-6 pointer-events-auto"
                  style={{
                    "z-index": EDITOR_MENU_Z_INDEX.blockMenu + 2,
                    "left": `${place()?.left}px`,
                    "top": `${place()?.top}px`,
                    "width": `${place()?.width}px`
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Escape") return;

                    event.stopPropagation();
                    close();
                  }}
                >
                  <Dynamic component={assistant().prompt} />
                </div>
              )}
            </Show>
          </Portal>
        )}
      </Show>
    </Show>
  );
};

export { AssistantPrompt };
