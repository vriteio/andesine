import {
  createDraft,
  type Draft,
  getDraftHref,
  onDraftsChange,
  readDrafts,
  saveDraft
} from "./drafts";
import { DropdownProvider, ShortcutsProvider, TooltipProvider } from "@andesine/components";
import { normalizeEntryTitle } from "@andesine/document";
import { Editor, type EditorInstance } from "@andesine/editor";
import { type Component, createSignal, onMount, Show } from "solid-js";

const SAVE_DELAY = 500;

// The real editor on a local draft, with the app's providers; changes stay in the browser.
const DraftEditor: Component = () => {
  const [draft, setDraft] = createSignal<Draft | null>(null);

  const handleEditor = (editor: EditorInstance, opened: Draft): (() => void) => {
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const save = (): void => {
      clearTimeout(timeout);
      timeout = undefined;
      // The stored draft may have moved since it opened.
      saveDraft({
        ...(readDrafts().find((current) => current.id === opened.id) ?? opened),
        title: normalizeEntryTitle(editor.state.doc.firstChild?.textContent ?? ""),
        content: editor.getJSON(),
        updatedAt: Date.now()
      });
    };
    const scheduleSave = (): void => {
      clearTimeout(timeout);
      timeout = setTimeout(save, SAVE_DELAY);
    };

    // Follows renames in the explorer.
    const syncTitle = (): void => {
      const title = readDrafts().find((current) => current.id === opened.id)?.title;
      const titleNode = editor.state.doc.firstChild;
      // A pending save holds newer typing than storage.
      const renamed =
        timeout === undefined &&
        title !== undefined &&
        titleNode &&
        title !== normalizeEntryTitle(titleNode.textContent);

      if (!renamed) return;

      editor.view.dispatch(editor.state.tr.insertText(title, 1, 1 + titleNode.content.size));
    };
    const stopSync = onDraftsChange(syncTitle);

    editor.on("update", scheduleSave);

    return () => {
      stopSync();
      editor.off("update", scheduleSave);
      if (timeout) save();
    };
  };

  onMount(() => {
    const id = new URLSearchParams(location.search).get("draft");
    const existing = readDrafts().find((current) => current.id === id);
    const opened = existing ?? createDraft();

    if (!existing) history.replaceState(history.state, "", getDraftHref(opened.id));

    setDraft(opened);
  });

  return (
    <TooltipProvider>
      <DropdownProvider>
        <ShortcutsProvider>
          <div class="flex h-full w-full md:px-1">
            <Show when={draft()} keyed>
              {(opened) => (
                <Editor
                  content={opened.content}
                  class="px-2.5 pb-5 pt-5 md:px-10 md:pb-10 md:pt-9"
                  onEditor={(editor) => handleEditor(editor, opened)}
                />
              )}
            </Show>
          </div>
        </ShortcutsProvider>
      </DropdownProvider>
    </TooltipProvider>
  );
};

export { DraftEditor };
