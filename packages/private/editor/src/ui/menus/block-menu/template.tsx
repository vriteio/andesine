import { Input, type MenuItem } from "@andesine/components";
import type { Editor } from "@tiptap/core";
import type { Accessor, Setter } from "solid-js";
import type { EditorTemplates } from "#editor/client-types";
import { getSelectedBlocks } from "#editor/lib/block-action-target";

interface TemplateMenuOptions {
  name: Accessor<string>;
  setName: Setter<string>;
  notify(type: "success" | "error", text: string): void;
  closeMenu(): void;
}

const MAX_TEMPLATE_NAME_LENGTH = 300;

/** "Save as template" for the selected blocks, with a name step in its submenu. */
const createTemplateMenuItems = (
  editor: Editor,
  templates: EditorTemplates,
  options: TemplateMenuOptions
): MenuItem[] => {
  const blocks = getSelectedBlocks(editor);

  if (!blocks) return [];

  const save = async () => {
    const name = options.name().trim();

    if (!name) return;

    options.setName("");
    options.closeMenu();

    try {
      await templates.save(
        name,
        blocks.map(({ node }) => JSON.parse(JSON.stringify(node.toJSON())))
      );
      options.notify("success", `Saved to templates as ${name}`);
    } catch (error) {
      options.notify("error", error instanceof Error ? error.message : "Failed to save template");
    }
  };

  return [
    {
      label: "Save as template",
      icon: "i-lucide:layout-template",
      subMenuClass: "w-64",
      items: [
        [
          () => (
            <div class="flex w-full min-w-0 flex-col gap-1 p-1 md:min-w-60">
              <Input
                class="w-full min-w-0 bg-base-50"
                label="Template name"
                placeholder="Template"
                maxLength={MAX_TEMPLATE_NAME_LENGTH}
                value={options.name()}
                setValue={options.setName}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "Enter") void save();
                }}
              />
            </div>
          )
        ],
        [
          {
            label: "Save template",
            icon: "i-lucide:check",
            // A getter, so only the submenu reads it and the name field keeps its focus.
            get disabled() {
              return !options.name().trim();
            },
            onClick: save
          }
        ]
      ]
    }
  ];
};

export { createTemplateMenuItems };
