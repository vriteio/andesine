import styles from "./styles.module.scss";
import { Checkbox, TagList } from "@andesine/components";
import { type Component, For, type ParentComponent, Match, Show, Switch } from "solid-js";
import clsx from "clsx";

interface Property {
  type: "text" | "date" | "select" | "multi-select" | "checkbox";
  label: string;
  value: string | boolean | string[];
}

interface PropertiesProps {
  properties: Property[];
}

interface FragmentLabelProps {
  label: string;
}

interface ElementViewProps {
  class?: string;
}

// Editor content column: `#editor-container` classes, as a block box as `.ProseMirror`, plus the copied `.prose-editor` rules.
const entryClass = clsx(
  styles.entry,
  "prose prose-headings:font-semibold prose-headings:text-base-700 prose-bold:text-base-700 relative mx-auto w-full max-w-[44rem]"
);

// Icons from `propertyTypeDetails` in `packages/private/editor/src/ui/views/property-view/menu.tsx`.
const propertyIcons: Record<Property["type"], string> = {
  "text": "i-lucide:text",
  "date": "i-lucide:calendar",
  "select": "i-lucide:circle-chevron-down",
  "multi-select": "i-lucide:list-collapse",
  "checkbox": "i-lucide:toggle-right"
};

// As the date picker's `MMM d, yyyy`; ISO dates are UTC midnight.
const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC"
});

// Text and dates are inputs in the editor; the rest are controls.
const isInput = (property: Property): boolean => ["text", "date"].includes(property.type);
// Read-only properties, as `packages/private/editor/src/ui/views/property-view` renders them.
// On mobile, a value wraps below its label only when both do not fit in one row.
const Properties: Component<PropertiesProps> = (props) => (
  <div class="not-prose flex flex-col">
    <div class="mt-3 hidden h-4 w-full items-center gap-2 md:flex">
      <span class="text-xs text-base-300">Properties</span>
      <div class="h-px flex-1 rounded-full bg-base-200" />
    </div>
    <For each={props.properties}>
      {(property) => (
        <div class="relative flex min-h-9 w-full flex-wrap items-start gap-x-4 md:flex-nowrap">
          {/* `FeatureMenu` opens the properties' overview from the label and the value. */}
          <button
            type="button"
            data-property
            class="flex h-9 min-w-0 max-w-full cursor-pointer items-center gap-1 text-sm font-medium md:w-48 md:shrink-0"
          >
            <div class={clsx("h-4.5 w-4.5 shrink-0 text-base-300", propertyIcons[property.type])} />
            <span class="min-w-0 truncate text-base-500">{property.label}</span>
          </button>
          <div class="flex min-h-9 min-w-0 flex-[1_1_auto] items-center py-0.5 md:flex-1">
            {/* A div, as the value holds buttons; the editor's hover: an input's for text, a shade for the rest. */}
            <div
              role="button"
              tabindex="0"
              aria-label={property.label}
              data-property
              class={clsx(
                "group/property-value relative flex w-full min-w-0 cursor-pointer rounded-lg focus-visible:outline-none",
                isInput(property) &&
                  "outline outline-1 -outline-offset-1 outline-transparent transition media-mouse:hover:(bg-base-0 shadow-md outline-base-200)"
              )}
            >
              <Show when={!isInput(property)}>
                <span class="pointer-events-none absolute inset-0 rounded-lg bg-gradient-to-r from-base-100 opacity-0 transition-opacity media-mouse:group-hover/property-value:opacity-100" />
              </Show>
              {/* Disabled for interactions, but at full opacity as the page's content. */}
              <div class="pointer-events-none relative z-1 flex min-w-0 [&_[data-disabled]]:!opacity-100 [&_button]:!opacity-100">
                <Switch
                  fallback={
                    <span class="flex h-7 items-center px-2 text-sm">
                      {property.value as string}
                    </span>
                  }
                >
                  <Match when={property.type === "date"}>
                    <span class="flex h-7 items-center px-2 text-sm">
                      {dateFormat.format(new Date(property.value as string))}
                    </span>
                  </Match>
                  <Match when={property.type === "checkbox"}>
                    <span class="px-1.5 py-1.25">
                      <Checkbox checked={property.value === true} label={property.label} disabled />
                    </span>
                  </Match>
                  <Match when={Array.isArray(property.value) || property.type === "select"}>
                    <TagList
                      class="px-1.5 py-1.25"
                      values={([] as string[]).concat(property.value as string)}
                      disabled
                    />
                  </Match>
                </Switch>
              </div>
            </div>
          </div>
        </div>
      )}
    </For>
  </div>
);
// A named fragment's label, as schema fragments show in the editor.
const FragmentLabel: Component<FragmentLabelProps> = (props) => (
  <div class="not-prose flex h-9 w-full items-center gap-1 text-sm font-medium">
    <span class="i-lucide:letter-text h-4.5 w-4.5 shrink-0 text-base-300" />
    <span class="mr-1 min-w-0 truncate text-base-500">{props.label}</span>
    <span class="h-px flex-1 rounded-full bg-base-200" />
  </div>
);
// An area an extension's element view could render in the document.
const ElementView: ParentComponent<ElementViewProps> = (props) => (
  <div class={clsx("not-prose relative my-2", props.class)}>{props.children}</div>
);

export { ElementView, entryClass, FragmentLabel, Properties, type Property };
