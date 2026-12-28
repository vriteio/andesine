import { Extension, mergeAttributes, Node, type NodeViewRenderer } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion from "@tiptap/suggestion";
import clsx from "clsx";
import { Show } from "solid-js";
import { render } from "solid-js/web";
import { MENTION_VIEW_CLASS } from "#editor/extensions/mentions";
import { MARK_CLASSES } from "#editor/ui/comments/comment-text";
import { SuggestionList } from "#editor/ui/suggestion-list";
import { createSuggestionMenu } from "#editor/ui/suggestion-menu";
import type { PromptItem, PromptItems, PromptOption } from "./content";
import { ReferenceLabel } from "./reference-label";

const referencesPluginKey = new PluginKey("references");

const createReferenceView = (
  getItem: (node: ProseMirrorNode) => PromptItem | undefined
): NodeViewRenderer => {
  return ({ node }) => {
    const dom = document.createElement("span");

    let label: HTMLSpanElement | undefined;

    const unmount = render(
      () => (
        <span ref={label} class={clsx(MARK_CLASSES.mention, MENTION_VIEW_CLASS)}>
          <Show when={getItem(node)}>
            {(item) => <ReferenceLabel name={item().name ?? "Untitled"} icon={item().icon} />}
          </Show>
        </span>
      ),
      dom
    );

    dom.className = "relative inline-flex";

    return {
      dom,
      selectNode: () => {
        label!.dataset.selected = "";
      },
      deselectNode: () => {
        delete label!.dataset.selected;
      },
      destroy: unmount
    };
  };
};
const Reference = Node.create({
  name: "reference",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { href: { default: null }, name: { default: "" } };
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-type": "reference" })];
  }
});
/** Before keymaps, so Enter picks an item. */
const References = Extension.create<{ items: PromptItems }>({
  name: "references",
  priority: 1100,
  addProseMirrorPlugins() {
    const { items } = this.options;

    return [
      Suggestion<PromptOption>({
        pluginKey: referencesPluginKey,
        char: "/",
        // Names have them.
        allowSpaces: true,
        editor: this.editor,
        // The menu searches the items itself, so it updates when they load.
        items: () => [],
        command: ({ editor, range, props: { href, name } }) => {
          editor
            .chain()
            .focus()
            .insertContentAt(range, [
              { type: "reference", attrs: { href, name } },
              { type: "text", text: " " }
            ])
            .run();
        },
        render: createSuggestionMenu({
          getItems: items.search,
          list: (props) => (
            <SuggestionList
              {...props}
              class="w-64"
              emptyText="No entries or collections found"
              getGroup={({ group }) => group}
            >
              {({ name, icon, detail }) => (
                <>
                  <div class="flex h-6 w-6 shrink-0 items-center justify-center">
                    <div class={clsx("h-5 w-5 text-base-400", icon)} />
                  </div>
                  <span class="min-w-0 truncate pl-1 text-left">{name}</span>
                  <Show when={detail}>
                    <span class="min-w-8 flex-1 truncate px-1.5 text-left text-xs font-normal text-base-400">
                      {detail}
                    </span>
                  </Show>
                </>
              )}
            </SuggestionList>
          )
        })
      })
    ];
  }
});

const createReferenceExtensions = (items: PromptItems) => {
  return [
    Reference.extend({
      addNodeView: () => {
        return createReferenceView(({ attrs: { href, name } }) => {
          const item = items.get(href);

          return item && { ...item, name: item.name ?? name };
        });
      }
    }),
    References.configure({ items })
  ];
};

export { createReferenceExtensions };
