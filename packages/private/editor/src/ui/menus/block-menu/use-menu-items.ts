import type { BlockActions, ElementViews } from "#editor/client-types";
import { getSelectedRequiredFields } from "#editor/lib/optional-fields";
import { sourceElements } from "#editor/ui/views/element-view/source-mode";
import type { MenuItem } from "@andesine/components";
import type { Editor, EditorEvents } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { createEffect, createSignal, on, onCleanup, untrack } from "solid-js";
import { createCodeBlockMenuItems } from "./code-block";
import { createElementMenuItems } from "./element";
import type { ElementPropsSources } from "./element-props";
import { createExtensionActionMenuItems } from "./extension-actions";
import { createImageMenuItems } from "./image";
import { createTableMenuItems } from "./table";
import { createTurnIntoMenuItem } from "./turn-into";

interface BlockMenuItemsOptions extends ElementPropsSources {
  readonly editor: Editor | null;
  readonly menuID: string;
  readonly menuOpened: boolean;
  readonly elementViews?: ElementViews;
  readonly blockActions?: BlockActions;
  notify(type: "success" | "error", text: string): void;
  getMenuAnchor(): DOMRect | null;
  holdTrigger(): () => void;
  closeMenu(): void;
}

type BlockMenuItems = NonNullable<MenuItem["items"]>;

/** The menu's items for the selection, kept while the menu is open on the same block for its forms' drafts. */
const useMenuItems = (options: BlockMenuItemsOptions) => {
  const [imageItems, setImageItems] = createSignal<BlockMenuItems>([]);
  const [codeItems, setCodeItems] = createSignal<BlockMenuItems>([]);
  const [elementItems, setElementItems] = createSignal<BlockMenuItems>([]);
  const [tableItems, setTableItems] = createSignal<BlockMenuItems>([]);
  const [turnIntoItems, setTurnIntoItems] = createSignal<BlockMenuItems>([]);
  const [extensionItems, setExtensionItems] = createSignal<BlockMenuItems>([]);
  const [requiredFields, setRequiredFields] = createSignal<ProseMirrorNode[]>([]);

  createEffect(() => {
    const editor = options.editor;
    let codeMenuKey: string | undefined;
    let elementMenuID: string | undefined;

    const updateMenuItems = (event?: EditorEvents["transaction"]) => {
      if (event && !event.transaction.docChanged && !event.transaction.selectionSet) return;

      const selection = editor?.state.selection;
      const codeNode =
        selection?.$from.parent.type.name === "codeBlock"
          ? selection.$from.parent
          : selection && editor?.state.doc.nodeAt(selection.from);
      const nextCodeMenuKey =
        codeNode?.type.name === "codeBlock"
          ? `${codeNode.attrs.id}:${codeNode.attrs.language || ""}`
          : undefined;

      if (!untrack(() => options.menuOpened) || nextCodeMenuKey !== codeMenuKey) {
        setCodeItems(
          editor && !editor.isDestroyed ? createCodeBlockMenuItems(editor, options.notify) : []
        );
        codeMenuKey = nextCodeMenuKey;
      }
      const nextElementID = editor?.state.doc.nodeAt(editor.state.selection.from)?.attrs.id;

      // Preserve the props form's drafts while the menu is open on the same element.
      if (!untrack(() => options.menuOpened) || nextElementID !== elementMenuID) {
        setElementItems(
          editor && !editor.isDestroyed
            ? createElementMenuItems(editor, options.elementViews, options)
            : []
        );
        elementMenuID = nextElementID;
      }

      setTableItems(editor && !editor.isDestroyed ? createTableMenuItems(editor) : []);
      setTurnIntoItems(editor && !editor.isDestroyed ? createTurnIntoMenuItem(editor) : []);
      setRequiredFields(editor && !editor.isDestroyed ? getSelectedRequiredFields(editor) : []);
      setExtensionItems(
        editor && !editor.isDestroyed && options.blockActions
          ? createExtensionActionMenuItems(editor, options.blockActions, options.menuID, options)
          : []
      );
    };

    updateMenuItems();
    editor?.on("transaction", updateMenuItems);
    onCleanup(() => editor?.off("transaction", updateMenuItems));
    // "Show tags" changes no transaction, but its label follows it.
    createEffect(
      on(
        sourceElements,
        () => {
          setElementItems(
            editor && !editor.isDestroyed
              ? createElementMenuItems(editor, options.elementViews, options)
              : []
          );
        },
        { defer: true }
      )
    );
  });

  createEffect(() => {
    const editor = options.editor;

    let imageMenuID: string | undefined;

    const updateMenuItems = (event?: EditorEvents["transaction"]) => {
      if (event && !event.transaction.docChanged && !event.transaction.selectionSet) return;

      const nextImageItems =
        editor && !editor.isDestroyed ? createImageMenuItems(editor, options.closeMenu) : [];
      const nextImageID = editor?.state.doc.nodeAt(editor.state.selection.from)?.attrs.id;

      // Preserve input drafts while the menu is open on the same image.
      if (
        !untrack(() => options.menuOpened) ||
        nextImageID !== imageMenuID ||
        !nextImageItems.length
      ) {
        setImageItems(nextImageItems);
        imageMenuID = nextImageID;
      }
    };

    updateMenuItems();
    editor?.on("transaction", updateMenuItems);
    onCleanup(() => editor?.off("transaction", updateMenuItems));
  });

  return {
    imageItems,
    codeItems,
    elementItems,
    tableItems,
    turnIntoItems,
    extensionItems,
    requiredFields
  };
};

export { useMenuItems };
export type { BlockMenuItems };
