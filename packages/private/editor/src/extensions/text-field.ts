import { Extension, Node } from "@tiptap/core";
import { history, redo, undo } from "@tiptap/pm/history";

const TextFieldDocument = Node.create({ name: "doc", topNode: true, content: "paragraph" });
const TextFieldHistory = Extension.create({
  name: "textFieldHistory",
  addProseMirrorPlugins() {
    return [history()];
  },
  addKeyboardShortcuts() {
    const run = (command: typeof undo) => command(this.editor.state, this.editor.view.dispatch);

    return { "Mod-z": () => run(undo), "Mod-Shift-z": () => run(redo), "Mod-y": () => run(redo) };
  }
});

export { TextFieldDocument, TextFieldHistory };
