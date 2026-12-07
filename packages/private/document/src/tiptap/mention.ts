import { mergeAttributes, Node } from "@tiptap/core";

const Mention = Node.create({
  name: "mention",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-id"),
        renderHTML: (attributes) => ({ "data-id": attributes.id })
      }
    };
  },
  parseHTML() {
    return [{ tag: "span[data-type='mention']" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-type": "mention" }), "@"];
  },
  renderText() {
    return "@";
  }
});

export { Mention };
