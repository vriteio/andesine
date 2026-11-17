import type { EditorProps } from "@andesine/editor";

interface Draft {
  id: string;
  title: string;
  content: NonNullable<EditorProps["content"]>;
  updatedAt: number;
}

const STORAGE_KEY = "andesine:drafts";
const CHANGE_EVENT = "andesine:drafts-change";
const starterContent: Draft["content"] = {
  type: "doc",
  content: [
    { type: "title", content: [{ type: "text", text: "My first entry" }] },
    {
      type: "property",
      attrs: { type: "select", label: "Status", value: "Draft", options: ["Draft", "Ready"] }
    },
    {
      type: "property",
      attrs: {
        type: "multi-select",
        label: "Tags",
        value: ["Guide"],
        options: ["Guide", "Changelog", "Internal"]
      }
    },
    {
      type: "fragment",
      attrs: { name: "Summary" },
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "A short summary your apps can read on its own." }]
        }
      ]
    },
    {
      type: "fragment",
      attrs: { name: "Content" },
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "This draft stays in your browser. Type " },
            { type: "text", marks: [{ type: "code" }], text: "/" },
            { type: "text", text: " to add blocks and elements." }
          ]
        },
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Write like a doc" }]
        },
        {
          type: "element",
          attrs: { name: "Callout", props: { type: "info" }, selfClosing: false },
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Custom elements keep their props and content." }]
            }
          ]
        }
      ]
    }
  ]
};

const readDrafts = (): Draft[] => {
  try {
    const drafts = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");

    return Array.isArray(drafts) ? drafts : [];
  } catch {
    return [];
  }
};
const writeDrafts = (drafts: Draft[]): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Without storage, the draft lives only until the page closes.
  }
};
const saveDraft = (draft: Draft): void => {
  writeDrafts([draft, ...readDrafts().filter((current) => current.id !== draft.id)]);
};
const deleteDraft = (id: string): void => {
  writeDrafts(readDrafts().filter((current) => current.id !== id));
};
const createDraft = (): Draft => {
  const draft: Draft = {
    id: crypto.randomUUID().slice(0, 8),
    title: "My first entry",
    content: structuredClone(starterContent),
    updatedAt: Date.now()
  };

  saveDraft(draft);

  return draft;
};
const getDraftHref = (id: string): string => `/try/?draft=${id}`;
// Also follows changes from other tabs.
const onDraftsChange = (callback: () => void): (() => void) => {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
};

export {
  createDraft,
  deleteDraft,
  getDraftHref,
  onDraftsChange,
  readDrafts,
  saveDraft,
  type Draft
};
