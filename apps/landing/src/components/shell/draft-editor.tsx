import { checkSession, redirectAfterAuth } from "./auth";
import {
  createDraft,
  type Draft,
  getDraftHref,
  notifyDraftsChange,
  onDraftsChange,
  readDrafts,
  saveDraft,
  validateName
} from "./drafts";
import { DropdownProvider, ShortcutsProvider, TooltipProvider } from "@andesine/components";
import { normalizeEntryTitle } from "@andesine/document";
import {
  Editor,
  type EditorComments,
  type EditorImages,
  type EditorInstance
} from "@andesine/editor";
import { notify } from "./notifications";
import { EDITOR_CONTENT_PADDING, EditorContentSkeleton } from "@andesine/web/landing";
import { type FeatureID, openFeature } from "./feature-menu";
import { links } from "../../links";
import { navigate } from "astro:transitions/client";
import { type Component, createSignal, onMount, Show } from "solid-js";

const SAVE_DELAY = 500;
// Images and comments need an account, so saving them shows the feature.
const featureFor = (id: FeatureID) => async (): Promise<null> => {
  await openFeature(id);

  return null;
};
const images: EditorImages = {
  enabled: () => true,
  renderPicker: (picker) => {
    queueMicrotask(() => {
      picker.onClose();
      void openFeature("images");
    });

    return null;
  },
  load: () => Promise.reject(new Error("Drafts have no stored images")),
  upload: featureFor("images"),
  uploadURL: featureFor("images"),
  attach: () => Promise.resolve()
};
// A rejection keeps the comment's text in its field.
const comments: EditorComments = {
  threads: [],
  canComment: true,
  canResolve: false,
  canApply: false,
  showSuggestions: false,
  authorName: "You",
  create: async () => {
    await openFeature("comments");

    throw new Error("Comments need an account");
  },
  reply: featureFor("comments"),
  update: featureFor("comments"),
  remove: featureFor("comments"),
  resolve: featureFor("comments"),
  reopen: featureFor("comments"),
  apply: featureFor("comments"),
  setApplied: featureFor("comments"),
  formatTime: (date) => new Date(date).toLocaleString()
};

// The real editor on a local draft, with the app's providers; changes stay in the browser.
const DraftEditor: Component = () => {
  const [draft, setDraft] = createSignal<Draft | null>(null);

  const handleEditor = (editor: EditorInstance, opened: Draft): (() => void) => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let savedAt = opened.updatedAt;

    const save = (): void => {
      const stored = readDrafts().find((current) => current.id === opened.id);
      const title = normalizeEntryTitle(editor.state.doc.firstChild?.textContent ?? "");

      clearTimeout(timeout);
      timeout = undefined;
      // The stored draft may have moved since it opened, or been deleted.
      if (!stored) return;
      // The editor brings back the last valid title, which saves again.
      if (validateName(title)) return;

      savedAt = Date.now();
      saveDraft({ ...stored, title, content: editor.getJSON(), updatedAt: savedAt });
    };
    const scheduleSave = (): void => {
      clearTimeout(timeout);
      timeout = setTimeout(save, SAVE_DELAY);
    };

    const flushSave = (): void => {
      if (timeout) save();
    };
    // Follows renames, deletions and edits, in the explorer or in other tabs.
    const syncDraft = (): void => {
      const stored = readDrafts().find((current) => current.id === opened.id);
      // A pending save holds newer typing than storage.
      const changedElsewhere = timeout === undefined && stored && stored.updatedAt !== savedAt;

      if (!stored) {
        stopSync();
        clearTimeout(timeout);
        notify({ type: "info", text: "The draft was deleted" });
        void navigate(links.pages.home);
        return;
      }

      if (!changedElsewhere) return;

      savedAt = stored.updatedAt;
      editor.commands.setContent(stored.content, { emitUpdate: false });
    };
    const stopSync = onDraftsChange(syncDraft);

    editor.on("update", scheduleSave);
    // Reloads and closed tabs don't dispose the editor.
    window.addEventListener("pagehide", flushSave);

    return () => {
      stopSync();
      editor.off("update", scheduleSave);
      window.removeEventListener("pagehide", flushSave);
      flushSave();
    };
  };

  onMount(async () => {
    if (await checkSession()) return redirectAfterAuth();

    const id = new URLSearchParams(location.search).get("draft");
    const drafts = readDrafts();
    const existing = drafts.find((current) => current.id === id);
    const missing = Boolean(id) && !existing;
    // Drafts stay in the browser, so without a known draft the latest one opens.
    const latest = existing ? undefined : drafts.toSorted((a, b) => b.updatedAt - a.updatedAt)[0];
    const opened = existing ?? latest ?? createDraft();

    if (missing) notify({ type: "info", text: "That draft isn't in this browser" });
    setDraft(opened);

    if (existing) return;

    history.replaceState(history.state, "", getDraftHref(opened.id));
    notifyDraftsChange();
  });

  return (
    <TooltipProvider>
      <DropdownProvider>
        <ShortcutsProvider>
          <div class="relative flex h-full w-full md:px-1">
            <Show
              when={draft()}
              keyed
              fallback={<EditorContentSkeleton class={EDITOR_CONTENT_PADDING} />}
            >
              {(opened) => (
                <Editor
                  content={opened.content}
                  initialTitle={opened.title}
                  validateTitle={validateName}
                  images={images}
                  comments={comments}
                  notify={(type, text) => notify({ type, text })}
                  class={EDITOR_CONTENT_PADDING}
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
