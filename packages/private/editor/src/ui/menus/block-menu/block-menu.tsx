import type {
  BlockActions,
  EditorAssistant,
  EditorComments,
  EditorIcons,
  EditorLinks,
  EditorTemplates,
  ElementViews
} from "#editor/client-types";
import { askAssistant } from "#editor/extensions/assistant-target";
import { isBlockSelection } from "#editor/extensions/block-selection";
import { getBlockCommentTarget, updateComments } from "#editor/extensions/comments";
import { isSharedBlock } from "#editor/extensions/suggesting";
import { DropdownMenu, IconButton, type MenuItem } from "@andesine/components";
import type { Editor } from "@tiptap/core";
import { Selection } from "@tiptap/pm/state";
import {
  createEffect,
  createSignal,
  mergeProps,
  on,
  type JSX,
  type ParentComponent,
  Show
} from "solid-js";
import { useBlockMenuContext } from "./context";
import { createTemplateMenuItems } from "./template";
import { useMenuItems, type BlockMenuItems } from "./use-menu-items";
import { useTrigger } from "./use-trigger";
import {
  isTargetInBlockSelection,
  type BlockControlRange,
  type BlockControlTarget
} from "#editor/ui/block-control-targeting";
import { BLOCK_CONTROL_SIZE, EDITOR_MENU_Z_INDEX, TOUCH_MEDIA_QUERY } from "#editor/ui/constants";
import { isPositionInInheritedField } from "#editor/ui/block-utils";
import { isBlockAtScrollEnd } from "#editor/ui/block-scroll";

interface BlockMenuProps {
  menuID: string;
  notify(type: "success" | "error", text: string): void;
  editor: Editor | null;
  /** Only copying and commenting. */
  readOnly?: boolean;
  assistant?: EditorAssistant;
  blockActions?: BlockActions;
  comments?: EditorComments;
  elementViews?: ElementViews;
  links?: EditorLinks;
  icons?: EditorIcons;
  templates?: EditorTemplates;
  textMenuSelectionRange: BlockControlRange | null;
  anchorPoint: { x: number; y: number } | null;
  /** The last context menu's point, which the dropdown keeps internally. */
  contextMenuPoint: { x: number; y: number } | null;
  menuOpened: boolean;
  setMenuOpened(opened: boolean): void;
}

type BlockMenuItem = MenuItem | (() => JSX.Element);

const getMenuGroups = (items: BlockMenuItems): BlockMenuItem[][] => {
  if (items.every((item): item is BlockMenuItem[] => Array.isArray(item)))
    return items.filter((group) => group.length > 0);

  return items.length ? [items.flat()] : [];
};

const BlockMenu: ParentComponent<BlockMenuProps> = (props) => {
  const { handleCopy, handleDelete, hasMenuItems } = useBlockMenuContext();
  const [triggerAvailable, setTriggerAvailable] = createSignal(false);
  const [contextMenuMode, setContextMenuMode] = createSignal(false);
  // Menus of block actions, which open in the menu's place, keep the trigger like the open menu.
  const [triggerHolds, setTriggerHolds] = createSignal(0);
  const [templateName, setTemplateName] = createSignal("");
  const {
    imageItems,
    codeItems,
    elementItems,
    tableItems,
    turnIntoItems,
    extensionItems,
    requiredFields
  } = useMenuItems(
    mergeProps(props, {
      getMenuAnchor: () => getMenuAnchor(),
      holdTrigger: () => holdTrigger(),
      closeMenu: () => handleOpenedChange(false)
    })
  );
  const {
    currentNodePos,
    coords,
    hoverAreaHeight,
    commentOffset,
    blockLayoutVersion,
    hoverAreaInert
  } = useTrigger({
    editor: () => props.editor,
    triggerAvailable,
    setTriggerAvailable,
    triggerPinned: () => triggerPinned(),
    contextMenuMode
  });

  let trigger: HTMLDivElement | undefined;

  const menuItems = (): BlockMenuItem[][] => {
    const tableActions = tableItems();
    // Required entry fields can't be removed, and a property's copy is of no use.
    const copyable = !requiredFields().some(({ type }) => type.name === "property");
    const deletable = !requiredFields().length;
    const copyItems: MenuItem[] = copyable
      ? [{ label: "Copy", icon: "i-lucide:copy", onClick: handleCopy, shortcut: "$mod+c" }]
      : [];
    const commentItems = [...createAssistantItems(), ...createCommentItems()];
    const templateItems =
      props.editor && props.templates
        ? createTemplateMenuItems(props.editor, props.templates, {
            name: templateName,
            setName: setTemplateName,
            notify: props.notify,
            closeMenu: () => handleOpenedChange(false)
          })
        : [];
    const items: MenuItem[] = [
      ...copyItems,
      ...(deletable
        ? [
            {
              label: "Delete",
              icon: "i-lucide:trash",
              onClick: handleDelete,
              color: "danger" as const,
              shortcut: "$mod+backspace"
            }
          ]
        : [])
    ];

    if (props.readOnly) return [copyItems, commentItems].filter((group) => group.length);

    if (tableActions.length > 0) {
      return [
        ...getMenuGroups(tableActions),
        ...getMenuGroups(elementItems()),
        commentItems,
        items
      ].filter((group) => group.length);
    }

    if (imageItems().length) {
      return [
        ...getMenuGroups(imageItems()),
        ...getMenuGroups(elementItems()),
        commentItems,
        items
      ].filter((group) => group.length);
    }

    return [
      ...getMenuGroups(codeItems()),
      ...getMenuGroups(turnIntoItems()),
      ...getMenuGroups(elementItems()),
      ...getMenuGroups(extensionItems()),
      commentItems,
      templateItems,
      ...getMenuGroups(items)
    ].filter((group) => group.length);
  };
  const createAssistantItems = (): MenuItem[] => {
    const { editor, assistant } = props;

    if (!editor || !assistant || props.readOnly) return [];

    return [
      {
        label: `Ask ${assistant.name}`,
        icon: "i-andesine:ande",
        onClick: () => askAssistant(editor, assistant)
      }
    ];
  };
  const createCommentItems = (): MenuItem[] => {
    const editor = props.editor;
    const draft = editor && props.comments?.canComment ? getBlockCommentTarget(editor) : null;

    if (!editor || !draft || !isSharedBlock(editor, draft.target.blockID!)) return [];

    return [
      {
        label: "Comment",
        icon: "i-tabler:message-plus",
        onClick: () => updateComments(editor, { draft })
      }
    ];
  };
  const hasElementForm = () => elementItems().some((item) => Array.isArray(item));
  const triggerPinned = () => props.menuOpened || triggerHolds() > 0;
  const handleOpenedChange = (opened: boolean) => {
    const isClosing = !opened && props.menuOpened;

    props.setMenuOpened(opened);

    if (!opened && !triggerHolds()) {
      setTriggerAvailable(false);
    }

    if (!isClosing) return;

    // The menu gives the focus back to its trigger, which a menu from the keyboard or a right
    // click doesn't show; the editor takes it, e.g. after Escape, to go on with the arrow keys.
    const isTouch = window.matchMedia(TOUCH_MEDIA_QUERY).matches;

    requestAnimationFrame(isTouch ? releaseBlockSelection : refocusEditor);
  };

  createEffect(
    on(
      () => props.menuOpened,
      (opened) => {
        if (!opened) setTemplateName("");
      }
    )
  );
  // On touch, the block selection's text range would stay shown over the block, and iOS only
  // toggles its menu on taps in it; the selection becomes a caret, without opening the keyboard.
  const releaseBlockSelection = () => {
    const editor = props.editor;

    if (!editor || editor.isDestroyed || !isBlockSelection(editor.state.selection)) return;

    const { state, view } = editor;
    const native = document.getSelection();
    const ownsNative = native?.rangeCount && view.dom.contains(native.anchorNode);

    if (ownsNative) native.collapseToStart();

    view.dispatch(state.tr.setSelection(Selection.near(state.selection.$from)));
  };
  const refocusEditor = () => {
    const editor = props.editor;
    const active = document.activeElement;
    const isLost =
      !active ||
      active === document.body ||
      Boolean(active.closest("[data-block-menu-trigger], [data-block-action-menu]"));

    if (editor && !editor.isDestroyed && isLost) editor.view.focus();
  };
  // Keeps the trigger shown and in place until the returned release is called.
  const holdTrigger = () => {
    let released = false;

    setTriggerHolds((holds) => holds + 1);

    return () => {
      if (released) return;

      released = true;
      setTriggerHolds((holds) => holds - 1);
      if (!triggerPinned()) setTriggerAvailable(false);
    };
  };
  // What the menu is anchored to: the context menu's point, another point, or the trigger.
  const getMenuAnchor = (): DOMRect | null => {
    const point = contextMenuMode() ? props.contextMenuPoint : props.anchorPoint;

    if (point) return new DOMRect(point.x, point.y, 0, 0);
    if (contextMenuMode()) return null;

    return trigger?.getBoundingClientRect() ?? null;
  };
  const getCurrentTarget = () => {
    const editor = props.editor;
    const pos = currentNodePos();

    // The position can be past the end of a shortened document.
    if (!editor || pos < 0 || pos >= editor.state.doc.content.size) return null;

    const node = editor.state.doc.nodeAt(pos);
    const dom = node ? editor.view.nodeDOM(pos) : null;

    return node && dom instanceof HTMLElement ? { dom, node, pos } : null;
  };
  const rangesOverlap = (target: BlockControlTarget, range: BlockControlRange): boolean => {
    return target.pos < range.to && target.pos + target.node.nodeSize > range.from;
  };
  const triggerVisible = () => {
    const target = getCurrentTarget();

    // The block's scroll position and width aren't reactive.
    blockLayoutVersion();

    // Hide the trigger when the menu was opened via 'right click' or when there's a text menu opened within the block area
    if (
      !triggerAvailable() ||
      !props.editor ||
      !target ||
      isPositionInInheritedField(props.editor.state.doc, target.pos) ||
      !hasMenuItems(target.node) ||
      !isBlockAtScrollEnd(target.dom)
    ) {
      return false;
    }
    if (contextMenuMode() && isTargetInBlockSelection(props.editor, target)) return false;
    if (props.textMenuSelectionRange && rangesOverlap(target, props.textMenuSelectionRange)) {
      return false;
    }

    return true;
  };

  return (
    <DropdownMenu
      title="Block actions"
      anchorPoint={props.anchorPoint}
      portal={false}
      positioningStrategy="absolute"
      onContextMenuChange={setContextMenuMode}
      trigger={() => (
        <div
          ref={trigger}
          class="absolute pointer-events-auto"
          data-block-menu-trigger
          data-menu
          style={{
            left: `${coords().left}px`,
            top: `${coords().top}px`,
            visibility: triggerVisible() ? "visible" : "hidden"
          }}
        >
          {/* A safe area from the comment button above. */}
          <Show when={commentOffset() > 0}>
            <div
              class="absolute -inset-x-2 pointer-events-auto"
              style={{
                top: `${-commentOffset() - 8}px`,
                height: `${commentOffset() + BLOCK_CONTROL_SIZE + 16}px`
              }}
            />
          </Show>
          {/* Over these blocks, it would take the hover from their scrollbars and handles. */}
          <Show when={!hoverAreaInert()}>
            <div
              class="absolute -left-2 top-0 w-2 pointer-events-auto"
              style={{ height: `${hoverAreaHeight()}px` }}
            />
            <div
              class="absolute left-0 w-full pointer-events-auto"
              style={{
                height: `${Math.max(0, hoverAreaHeight() - BLOCK_CONTROL_SIZE)}px`,
                top: `${BLOCK_CONTROL_SIZE}px`
              }}
            />
          </Show>
          <IconButton
            icon="i-lucide:ellipsis"
            onClick={(event) => {
              event.stopPropagation();
              event.preventDefault();

              if (!props.editor) {
                return;
              }

              const target = getCurrentTarget();

              if (
                target &&
                (!isBlockSelection(props.editor.state.selection) ||
                  !isTargetInBlockSelection(props.editor, target))
              ) {
                props.editor
                  .chain()
                  .focus(undefined, { scrollIntoView: false })
                  .setBlockSelection({
                    from: target.pos,
                    to: target.pos + target.node.nodeSize,
                    depth: props.editor.state.doc.resolve(target.pos).depth
                  })
                  .run();
              }

              setTriggerAvailable(true);
              props.setMenuOpened(true);
            }}
          />
        </div>
      )}
      class="absolute inset-0 pointer-events-none"
      style={{
        // Over the comment buttons while open.
        "z-index": String(EDITOR_MENU_Z_INDEX.blockMenu + (props.menuOpened ? 2 : 0))
      }}
      opened={props.menuOpened}
      setOpened={handleOpenedChange}
      cardProps={{
        ...{ "data-block-action-menu": props.menuID },
        class: imageItems().length || codeItems().length || hasElementForm() ? "w-64" : "w-48"
      }}
      items={menuItems()}
    />
  );
};

export { BlockMenu };
