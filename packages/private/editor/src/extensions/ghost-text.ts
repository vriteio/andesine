import { type Editor, Extension, isNodeEmpty } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import {
  type EditorState,
  Plugin,
  PluginKey,
  TextSelection,
  type Transaction
} from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type {
  EditorGhostText,
  EditorGhostTextInput,
  EditorGhostTextOutline,
  EditorPrompt
} from "#editor/client-types";
import { isPromptFirst } from "#editor/lib/prompt-line";

interface GhostTextState {
  session: symbol;
  kind: EditorGhostTextInput["kind"];
  pos: number;
  lead: string;
  text: string;
  used: number;
  finished: boolean;
  dismissed: boolean;
  held: boolean;
}
interface GhostTextLook {
  key?: string;
  hoverable?: boolean;
}
interface GhostTextOptions {
  ghostText(): EditorGhostText | undefined;
  prompt?(): EditorPrompt | undefined;
}
interface PreparedOutline {
  key: string;
  title: string;
  at: number;
  done: Promise<void>;
}

type GhostTextPart = "all" | "word";
type GhostTextChange = Partial<
  Pick<GhostTextState, "text" | "used" | "finished" | "dismissed" | "held">
>;

const REQUEST_DELAY = 200;
const WORD_REQUEST_DELAY = 400;
const PREPARE_DELAY = 1000;
/** The server keeps what it prepared for 10 minutes. */
const PREPARED_FOR = 300_000;
const MAX_TITLE_LENGTH = 1000;
const MAX_TEXT_BEFORE = 6000;
const MAX_TEXT_AFTER = 2000;
const MAX_HEADINGS = 20;
const MAX_HEADING_LENGTH = 200;
const MIN_LEAD_LENGTH = 3;
const MAX_OPEN_HEADING_LENGTH = 50;
const MAX_OPEN_PARAGRAPH_LENGTH = 150;
const SENTENCE_END = /[.!?…。！？]["'”’)\]]*\s*$/;
const IN_WORD = /[^\s\p{P}]$/u;
const LIST_ITEMS = ["listItem", "taskItem"];
const TABLE_CELLS = ["tableCell", "tableHeader"];

const ghostTextKey = new PluginKey<GhostTextState | null>("ghostText");
const isComplete = (parent: ProseMirrorNode, lead: string): boolean => {
  if (parent.type.name === "heading") return lead.length > MAX_OPEN_HEADING_LENGTH;

  return lead.length > MAX_OPEN_PARAGRAPH_LENGTH && SENTENCE_END.test(lead);
};
const getLead = ({ selection: { $from } }: EditorState): string => {
  return $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
};
const isAtBlockEnd = ({ selection }: EditorState): boolean => {
  const { $from, empty } = selection;

  return (
    selection instanceof TextSelection && empty && $from.parentOffset === $from.parent.content.size
  );
};
const getKind = (state: EditorState): GhostTextState["kind"] | null => {
  const { doc, selection } = state;
  const { $from } = selection;
  const { parent } = $from;
  const isText = ["paragraph", "heading"].includes(parent.type.name);

  if (!isAtBlockEnd(state) || !isText || !doc.firstChild?.textContent.trim()) return null;

  if (parent.content.size > 0) {
    const lead = getLead(state);
    const isPlain = !$from.marks().some(({ type }) => ["link", "code"].includes(type.name));
    const isLongEnough = lead.trim().length >= MIN_LEAD_LENGTH && !lead.startsWith("/");

    return isPlain && isLongEnough && !isComplete(parent, lead) ? "continue" : null;
  }

  if (parent.type.name === "heading") return "heading";

  const container = $from.node(-1);
  const index = $from.index(-1);
  const previous = index > 0 ? container.child(index - 1) : null;

  if (previous?.type.name === "heading" && previous.textContent.trim()) return "section";
  if (container.type.name === "fragment" && container.childCount === 1) return "field";

  if (TABLE_CELLS.includes(container.type.name)) {
    return container.childCount === 1 ? "table_cell" : null;
  }

  if (LIST_ITEMS.includes(container.type.name) && index === 0) {
    const itemIndex = $from.index(-2);
    const list = $from.node(-2);
    const listIndex = $from.index(-3);
    const context =
      itemIndex > 0
        ? list.child(itemIndex - 1)
        : listIndex > 0
          ? $from.node(-3).child(listIndex - 1)
          : null;

    return context?.textContent.trim() ? "list_item" : null;
  }

  const isEmptyEntry =
    container === doc &&
    doc.children.every((node, position) => position === 0 || isNodeEmpty(node));

  if (isEmptyEntry) return "empty_entry";

  return "paragraph";
};
const getText = (doc: ProseMirrorNode, from: number, to: number): string => {
  const lines: string[] = [];

  doc.nodesBetween(from, to, (node, pos, parent) => {
    if (pos < from || node.type.name === "title") return true;
    if (node.type.name === "fragment") lines.push(`[${node.attrs.name}]`);

    if (node.type.name === "property") {
      const value = [node.attrs.value ?? ""].flat().join(", ");

      if (value) lines.push(`[${node.attrs.label}] ${value}`);
    }

    if (node.type.name === "tableRow") {
      const cells: string[] = [];

      node.forEach((cell, offset) => {
        if (pos + 1 + offset < to) cells.push(cell.textContent);
      });
      lines.push(`| ${cells.join(" | ")}`);

      return false;
    }

    if (!node.isTextblock) return true;

    const isListItem = LIST_ITEMS.includes(parent?.type.name ?? "");
    const heading = node.type.name === "heading" ? `${"#".repeat(node.attrs.level)} ` : "";

    if (node.textContent) lines.push(`${heading}${isListItem ? "- " : ""}${node.textContent}`);

    return false;
  });

  return lines.join("\n");
};
const getOutline = (doc: ProseMirrorNode): EditorGhostTextOutline => ({
  title: (doc.firstChild?.textContent ?? "").trim().slice(0, MAX_TITLE_LENGTH),
  headings: doc.children
    .filter(({ type, textContent }) => type.name === "heading" && textContent.trim())
    .slice(0, MAX_HEADINGS)
    .map(({ textContent }) => textContent.trim().slice(0, MAX_HEADING_LENGTH))
});
const getShownText = ({ text, used }: GhostTextState): string => text.slice(used);
const isGhostTextShown = (state: EditorState): boolean => {
  const ghostText = ghostTextKey.getState(state);

  return Boolean(ghostText && getShownText(ghostText));
};
const advance = (
  previous: GhostTextState,
  transaction: Transaction,
  state: EditorState
): GhostTextState | null => {
  const { $from, empty } = state.selection;
  const start = transaction.mapping.map(previous.pos, -1);
  const isAhead = empty && start < $from.pos && start >= $from.start();

  if (!transaction.docChanged || !isAhead) return null;

  const typed = state.doc.textBetween(start, $from.pos, "\n", "\ufffc");
  const rest = getShownText(previous);

  if (!rest.startsWith(typed)) return null;

  const place = { pos: $from.pos, lead: getLead(state) };

  if (rest.slice(typed.length).trim() || !previous.finished) {
    return { ...previous, ...place, used: previous.used + typed.length };
  }

  const kind = getKind(state);

  if (!kind) return null;

  // The next one waits until the user writes, or they would never end.
  return { ...previous, ...place, kind, text: "", used: 0, dismissed: true };
};
/** Prompts let clicks through to the text. */
const createGhostTextElement = (text: string, { key, hoverable }: GhostTextLook = {}) => {
  const element = document.createElement("span");

  element.className = `${hoverable ? "" : "pointer-events-none "}select-none text-base-300`;
  element.setAttribute("aria-hidden", "true");
  element.setAttribute("data-ghost-text", "");
  element.append(text);

  if (key) {
    const hint = document.createElement("kbd");

    hint.className =
      "not-prose ml-1.5 rounded border border-base-200 px-1 font-sans text-xs font-normal text-base-400";
    hint.textContent = key;
    element.append(hint);
  }

  return element;
};
const acceptGhostText = (
  { state, view }: Editor,
  ghostText: EditorGhostText | undefined,
  part: GhostTextPart
): boolean => {
  const shown = ghostTextKey.getState(state);
  const rest = shown ? getShownText(shown) : "";
  const text = part === "all" ? rest.trimEnd() : /^\s*\S+/.exec(rest)?.[0];

  if (!shown || !text) return false;

  view.dispatch(state.tr.insertText(text, shown.pos).scrollIntoView());
  ghostText?.track("accepted", { kind: shown.kind, part, accepted_chars: text.length });

  return true;
};
const dismissGhostText = (
  { state, view }: Editor,
  ghostText: EditorGhostText | undefined
): boolean => {
  const shown = ghostTextKey.getState(state);

  if (!shown || !getShownText(shown)) return false;

  view.dispatch(state.tr.setMeta(ghostTextKey, { text: "", dismissed: true }));
  ghostText?.track("dismissed", { kind: shown.kind });

  return true;
};
const holdGhostText = ({ state, view }: Editor, held: boolean): void => {
  view.dispatch(state.tr.setMeta(ghostTextKey, { held }));
};
const createRequester = (editor: Editor, view: EditorView, options: GhostTextOptions) => {
  let session: symbol | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let prepareTimer: ReturnType<typeof setTimeout> | undefined;
  let prepared: PreparedOutline | undefined;

  const prepare = async (): Promise<void> => {
    const ghostText = options.ghostText();
    const outline = getOutline(view.state.doc);

    if (!ghostText || !view.editable || !outline.title) return;

    const key = JSON.stringify(outline);
    const isFresh = prepared?.key === key && performance.now() - prepared.at < PREPARED_FOR;

    if (!isFresh) {
      prepared = {
        key,
        title: outline.title,
        at: performance.now(),
        // Suggestions work without it.
        done: ghostText.prepare(outline).catch(() => {})
      };
    }

    await prepared!.done;
  };
  const schedulePrepare = () => {
    clearTimeout(prepareTimer);
    prepareTimer = setTimeout(prepare, PREPARE_DELAY);
  };
  const cancel = () => {
    clearTimeout(timer);
    controller?.abort();
  };
  const request = async () => {
    const ghostText = options.ghostText();
    const state = ghostTextKey.getState(view.state);
    const desktop = window.matchMedia("(min-width: 768px)").matches;

    if (!ghostText || !state || !desktop || view.composing) return;
    if (isPromptFirst(editor, view.state, options.prompt?.())) return;

    const { doc } = view.state;
    const { kind, pos, lead } = state;
    const { signal } = (controller = new AbortController());
    const startedAt = performance.now();
    const input: EditorGhostTextInput = {
      kind,
      title: doc.firstChild!.textContent.trim().slice(0, MAX_TITLE_LENGTH),
      before: getText(doc, 0, pos).slice(-MAX_TEXT_BEFORE),
      after: getText(doc, pos, doc.content.size).slice(0, MAX_TEXT_AFTER)
    };

    let text = "";

    try {
      if (prepared?.title !== input.title) await prepare();
      if (signal.aborted) return;

      for await (const delta of ghostText.complete(input, signal)) {
        if (signal.aborted) return;

        if (!text) {
          const latency = Math.round(performance.now() - startedAt);

          ghostText.track("shown", { kind, latency_ms: latency });
        }

        // The user can stop at the end of a word, before the space.
        if (!text && kind === "continue" && /[.,;:!?…)]$/.test(lead)) text = " ";

        text += delta;
        view.dispatch(view.state.tr.setMeta(ghostTextKey, { text }).setMeta("addToHistory", false));
      }

      if (text && !signal.aborted) {
        view.dispatch(
          view.state.tr.setMeta(ghostTextKey, { finished: true }).setMeta("addToHistory", false)
        );
      }
    } catch {
      // Only a suggestion, so a failure shows nothing.
    }
  };

  schedulePrepare();

  return {
    update: (_: EditorView, previousState: EditorState) => {
      const state = ghostTextKey.getState(view.state);

      if (previousState.doc !== view.state.doc) schedulePrepare();
      if (state?.dismissed) cancel();
      if (state?.session === session) return;

      cancel();
      session = state?.session;
      if (!state) return;

      timer = setTimeout(request, IN_WORD.test(state.lead) ? WORD_REQUEST_DELAY : REQUEST_DELAY);
    },
    destroy: () => {
      cancel();
      clearTimeout(prepareTimer);
    }
  };
};
const GhostText = Extension.create<GhostTextOptions>({
  name: "ghostText",
  // Before other Tab and Escape keys, e.g. of lists and fields.
  priority: 200,
  addOptions() {
    return { ghostText: () => undefined };
  },
  addKeyboardShortcuts() {
    const { ghostText } = this.options;

    return {
      "Tab": ({ editor }) => acceptGhostText(editor, ghostText(), "all"),
      "Mod-ArrowRight": ({ editor }) => acceptGhostText(editor, ghostText(), "word"),
      "Escape": ({ editor }) => dismissGhostText(editor, ghostText())
    };
  },
  addProseMirrorPlugins() {
    const { editor, options } = this;

    return [
      new Plugin<GhostTextState | null>({
        key: ghostTextKey,
        state: {
          init: () => null,
          apply: (transaction, previous, _, state) => {
            const change: GhostTextChange | undefined = transaction.getMeta(ghostTextKey);
            const isHeld = change?.held ?? previous?.held;
            const isActive = editor.isEditable && (editor.isFocused || isHeld);
            const advanced = isActive && previous && advance(previous, transaction, state);

            if (advanced) return advanced;

            const kind = isActive ? getKind(state) : null;
            const pos = state.selection.from;
            const lead = getLead(state);
            // Accepted words change the kind, e.g. of an empty line.
            const isStarted = isActive && isAtBlockEnd(state) && Boolean(previous?.used);
            // Edits elsewhere, e.g. by other people, keep it.
            const isSamePlace =
              previous?.lead === lead &&
              transaction.mapping.map(previous.pos) === pos &&
              (isStarted || (kind && previous.kind === kind));

            if (!isSamePlace) {
              if (!kind) return null;

              return {
                session: Symbol(),
                kind,
                pos,
                lead,
                text: "",
                used: 0,
                finished: false,
                dismissed: false,
                held: false
              };
            }

            return { ...previous, pos, ...change };
          }
        },
        view: (view) => createRequester(editor, view, options),
        props: {
          decorations: (state) => {
            const ghostText = ghostTextKey.getState(state);
            const text = ghostText && getShownText(ghostText);

            if (!text) return null;

            return DecorationSet.create(state.doc, [
              Decoration.widget(
                ghostText.pos,
                () => createGhostTextElement(text, { hoverable: true }),
                {
                  key: `ghost-text-${text}`,
                  side: 1
                }
              )
            ]);
          }
        }
      })
    ];
  }
});

export {
  acceptGhostText,
  createGhostTextElement,
  dismissGhostText,
  GhostText,
  holdGhostText,
  isGhostTextShown
};
export type { GhostTextPart };
