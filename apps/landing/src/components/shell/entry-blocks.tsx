import styles from "./styles.module.scss";
import { type Component, type ParentComponent } from "solid-js";
import clsx from "clsx";

interface FragmentLabelProps {
  label: string;
}

interface ElementViewProps {
  class?: string;
}

// Editor content column: `#editor-container` classes, as a block box as `.ProseMirror`, plus the copied `.prose-editor` rules.
const entryClass = clsx(
  styles.entry,
  "prose prose-headings:font-semibold prose-headings:text-gray-700 prose-bold:text-gray-700 relative mx-auto w-full max-w-[44rem]"
);

// A named fragment's label, as schema fragments show in the editor.
const FragmentLabel: Component<FragmentLabelProps> = (props) => (
  <div class="not-prose flex h-9 w-full items-center gap-1 text-sm font-medium">
    <span class="i-lucide:letter-text h-4.5 w-4.5 shrink-0 text-gray-300" />
    <span class="mr-1 min-w-0 truncate text-gray-500">{props.label}</span>
    <span class="h-px flex-1 rounded-full bg-gray-200" />
  </div>
);
// An area an extension's element view could render in the document.
const ElementView: ParentComponent<ElementViewProps> = (props) => (
  <div class={clsx("not-prose relative my-2", props.class)}>{props.children}</div>
);

export { ElementView, entryClass, FragmentLabel };
