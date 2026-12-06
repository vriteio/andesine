import { Tooltip } from "@andesine/components";
import { For, onMount, onCleanup } from "solid-js";
import type { Editor } from "@tiptap/core";
import type { EditorDiffChange } from "../../client-types";

interface VersionDiffBadgesProps {
  alignToBlock?: boolean;
  editor?: Editor;
  getPos?(): number | undefined;
  types: Array<EditorDiffChange["type"]>;
}

const CHANGE_ICONS: Record<EditorDiffChange["type"], string> = {
  added: "i-lucide:plus",
  modified: "i-lucide:circle",
  removed: "i-lucide:minus"
};
// Badges end this far left of the content, as for top-level blocks.
const BADGES_GAP = 16;

const VersionDiffBadges = (props: VersionDiffBadgesProps) => {
  let badges: HTMLSpanElement | undefined;

  onMount(() => {
    const editor = props.editor;
    let disposed = false;

    const refresh = () => {
      const anchor = badges?.parentElement;
      const root = anchor?.closest<HTMLElement>(".ProseMirror");

      if (disposed || !badges || !anchor?.isConnected || !root) return;

      const anchorRect = anchor.getBoundingClientRect();
      const contentLeft =
        root.getBoundingClientRect().left + parseFloat(getComputedStyle(root).paddingLeft);
      // One column for all, e.g. not over a nested list's markers.
      badges.style.right = `${anchorRect.left - contentLeft + BADGES_GAP}px`;

      const pos = props.alignToBlock && !editor?.isDestroyed ? props.getPos?.() : undefined;
      const block = typeof pos === "number" ? editor?.view.nodeDOM(pos) : null;

      if (block instanceof HTMLElement) {
        badges.style.top = `${block.getBoundingClientRect().top - anchorRect.top}px`;
      }
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refresh);

    queueMicrotask(() => {
      const root = badges?.closest<HTMLElement>(".ProseMirror");
      const pos = props.alignToBlock && !editor?.isDestroyed ? props.getPos?.() : undefined;
      const block = typeof pos === "number" ? editor?.view.nodeDOM(pos) : null;

      if (disposed) return;

      if (root) observer?.observe(root);
      if (block instanceof HTMLElement) observer?.observe(block);
      refresh();
    });
    editor?.on("transaction", refresh);
    window.addEventListener("resize", refresh);
    onCleanup(() => {
      disposed = true;
      observer?.disconnect();
      editor?.off("transaction", refresh);
      window.removeEventListener("resize", refresh);
    });
  });

  return (
    <span ref={badges} class="version-diff-badges">
      <For each={props.types}>
        {(type) => {
          const label = `${type[0].toUpperCase()}${type.slice(1)}`;

          return (
            <Tooltip content={label} placement="top" wrapperClass="shrink-0" fixed>
              <span class={`version-diff-badge version-diff-badge-${type}`} aria-label={label}>
                <span class={`version-diff-badge-icon ${CHANGE_ICONS[type]}`} />
              </span>
            </Tooltip>
          );
        }}
      </For>
    </span>
  );
};

export { VersionDiffBadges };
