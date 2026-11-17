import styles from "./styles.module.scss";
import {
  ElementView,
  entryClass,
  FaqView,
  FragmentLabel,
  type Property,
  PropertyRow
} from "./entry-blocks";
import { pricingFaqItems } from "../sections/faq";
import { type Component, For, type JSX } from "solid-js";
import clsx from "clsx";

interface PricingEntryProps {
  pricing?: JSX.Element;
}

const properties: Property[] = [
  { icon: "i-lucide:list-collapse", label: "Plans", tags: ["Free", "Pro", "Self-hosted"] },
  { icon: "i-lucide:list-collapse", label: "Pro", tags: ["$12 USD / seat / month"] },
  { icon: "i-lucide:list-collapse", label: "Agents", tags: ["No seat needed"] }
];

// The classic pricing page as a view-only entry.
const PricingEntry: Component<PricingEntryProps> = (props) => (
  <article aria-labelledby="pricing-entry-title" class={entryClass}>
    <header class={clsx(styles.title, "not-prose")}>
      <h1 id="pricing-entry-title">Pricing</h1>
    </header>
    <FragmentLabel label="Summary" />
    <p>Free for small teams. Pro for growing ones. Free to self-host.</p>
    <div class="not-prose mt-3 hidden h-4 w-full items-center gap-2 md:flex">
      <span class="text-xs text-gray-300">Properties</span>
      <div class="h-px flex-1 rounded-full bg-gray-200" />
    </div>
    <For each={properties}>{(property) => <PropertyRow {...property} />}</For>
    <FragmentLabel label="Content" />
    <h2>Simple pricing.</h2>
    <p>Start writing. Grow together.</p>
    <ElementView>{props.pricing}</ElementView>
    <h2>A few more answers.</h2>
    <p>Before you start writing.</p>
    <FaqView items={pricingFaqItems} />
  </article>
);

export { PricingEntry };
