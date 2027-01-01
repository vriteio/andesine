import {
  type Accessor,
  type Component,
  createEffect,
  createMemo,
  onCleanup,
  untrack
} from "solid-js";
import { createSlashMenuPlugin, slashMenuPluginKey } from "./plugin";
import { type Editor } from "@tiptap/core";
import {
  createAssistantItems,
  createElementViewItems,
  createSlashMenuItems,
  createTemplateItems,
  withElementItems
} from "./items";
import type {
  EditorAssistant,
  EditorMode,
  EditorTemplates,
  ElementViews
} from "#editor/client-types";
import type { SlashMenuItem } from "./component";
import { MobileSlashMenuTrigger } from "./mobile-trigger";

interface SlashMenuProps {
  editor: Editor;
  menuContainerRef: Accessor<HTMLElement | null>;
  mode: EditorMode;
  elementViews?: ElementViews;
  templates?: EditorTemplates;
  assistant?: EditorAssistant;
  suggestedItem?: string;
  onBlockAdd?(): void;
}

const SlashMenu: Component<SlashMenuProps> = (props) => {
  const menuItems = createSlashMenuItems();
  const elementItems = createMemo(() => createElementViewItems(props.elementViews?.list() ?? []));
  const templateItems = createMemo(() => createTemplateItems(props.templates));
  const assistantItems = createMemo(() => createAssistantItems(props.assistant));
  const blockItems = createMemo(() => {
    return [...withElementItems(menuItems, elementItems()), ...templateItems()].map((item) => ({
      ...item,
      command: (params: Parameters<SlashMenuItem["command"]>[0]) => {
        const result = item.command(params);

        // After the change, or the next onboarding prompt would count as shown on the replaced line.
        props.onBlockAdd?.();

        return result;
      }
    }));
  });
  const items = () => {
    const allItems = [...blockItems(), ...assistantItems()];
    const suggested = allItems.find(({ label }) => label === props.suggestedItem);

    if (!suggested) return allItems;

    return [{ ...suggested, group: "Suggested" }, ...allItems.filter((item) => item !== suggested)];
  };

  createEffect(() => {
    const slashMenuPlugin = createSlashMenuPlugin({
      editor: props.editor,
      menuContainerRef: props.menuContainerRef,
      menuItems: items,
      mode: props.mode
    });

    const editor = props.editor;

    // Registering updates every plugin view; their reactive reads must not re-run this effect.
    untrack(() =>
      editor.registerPlugin(slashMenuPlugin, (plugin, plugins) => [plugin, ...plugins])
    );
    onCleanup(() => untrack(() => editor.unregisterPlugin(slashMenuPluginKey)));
  });
  return (
    <MobileSlashMenuTrigger
      editor={props.editor}
      menuContainerRef={props.menuContainerRef}
      mode={props.mode}
      items={items}
    />
  );
};

export { SlashMenu };
