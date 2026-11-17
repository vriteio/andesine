import styles from "./styles.module.scss";
import faqStyles from "../sections/faq/styles.module.scss";
import { type generalFaqItems } from "../sections/faq";
import { type Component, For, type ParentComponent, Show } from "solid-js";
import clsx from "clsx";

interface Property {
  icon: string;
  label: string;
  tags?: string[];
  checked?: boolean;
}

interface FragmentLabelProps {
  label: string;
}

interface ElementViewProps {
  class?: string;
}

interface FaqViewProps {
  items: typeof generalFaqItems;
}

// Editor content column: `#editor-container` classes plus the copied `.prose-editor` rules.
const entryClass = clsx(
  styles.entry,
  "prose prose-headings:font-semibold prose-headings:text-gray-700 prose-bold:text-gray-700 relative mx-auto flex w-full max-w-[44rem] flex-col"
);

// Copies `packages/private/editor/src/ui/views/property-view`.
const PropertyRow: Component<Property> = (props) => (
  <div class="not-prose relative flex min-h-9 w-full flex-col items-start md:flex-row md:gap-4">
    <div class="flex h-9 w-full min-w-0 items-center gap-1 text-sm font-medium md:w-48">
      <div class={clsx(props.icon, "h-4.5 w-4.5 shrink-0 text-gray-300")} />
      <span class="min-w-0 truncate text-gray-500">{props.label}</span>
    </div>
    <div class="flex min-h-9 w-full min-w-0 flex-1 flex-wrap items-center gap-1 py-0.5">
      <Show when={props.checked}>
        <span role="img" aria-label="Yes" class={styles.checkbox} />
      </Show>
      <For each={props.tags}>
        {(tag) => (
          <span class="rounded-lg bg-white px-1.5 py-0.5 text-sm font-medium text-gray-500 shadow-sm outline outline-1 outline-gray-200">
            {tag}
          </span>
        )}
      </For>
    </div>
  </div>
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
// Questions as an accordion element view.
const FaqView: Component<FaqViewProps> = (props) => (
  <ElementView class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
    <For each={props.items}>
      {(item) => (
        <details
          name="landing-faq"
          class={clsx(faqStyles.item, "border-b border-gray-200 last:border-b-0")}
        >
          <summary class="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 font-medium">
            <span>{item.question}</span>
            <span
              aria-hidden="true"
              class={clsx(faqStyles.indicator, "i-lucide:plus h-4.5 w-4.5 shrink-0 text-gray-400")}
            />
          </summary>
          <div class={clsx(faqStyles.answer, "px-4 pb-4 leading-7 text-gray-500")}>
            <p>{item.answer}</p>
          </div>
        </details>
      )}
    </For>
  </ElementView>
);

export { ElementView, entryClass, FaqView, FragmentLabel, PropertyRow, type Property };
