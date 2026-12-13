import { links } from "../../links";
import { Button } from "@andesine/components/primitives";
import { type Component, For } from "solid-js";
import { tableClass } from "../shared/content-blocks";
import styles from "../shell/styles.module.scss";
import clsx from "clsx";

interface PlanFeaturesProps {
  label: string;
  features: string[];
  inverted?: boolean;
}

interface ComparisonGroup {
  label: string;
  rows: Array<[feature: string, free: string, pro: string]>;
}

interface ComparisonValueProps {
  value: string;
}

// Prices and Pro allowances match the web app's billing/subscription-section UI
// and apps/web/src/lib/api/config.ts. There is no advertised annual plan or trial.
const freeFeatures = [
  "Up to 3 members",
  "50K API calls, 5K AI credits",
  "GitHub Sync, MCP, and API",
  "A hosted docs site"
];
const proFeatures = [
  "Unlimited members and roles",
  "150K API calls, 15K AI credits",
  "Custom domains, private repos",
  "30-day history, 50 GiB storage"
];
const comparison: ComparisonGroup[] = [
  {
    label: "Team",
    rows: [
      ["Members", "Up to 3", "$12 per member a month"],
      ["Roles", "All members are admins", "Default and custom roles"],
      ["Groups and restricted collections", "—", "Included"]
    ]
  },
  {
    label: "Collaboration",
    rows: [
      ["Comments and suggestions", "Included", "Included"],
      ["Sharing by link or email", "Included", "Included"],
      ["Guests", "—", "$6 per guest a month"]
    ]
  },
  {
    label: "Usage",
    rows: [
      ["API calls each month", "50,000", "150,000 per seat, shared"],
      ["AI credits each month", "5,000", "15,000 per seat, shared"],
      ["Extra usage", "Stops at the limit", "$1 per 50K API calls or 5K AI credits"],
      ["Spending limit", "—", "Included"]
    ]
  },
  {
    label: "Content",
    rows: [
      ["Collections, schemas, and publishing", "Included", "Included"],
      ["Version history", "7 days", "30 days"],
      ["Image storage", "1 GiB", "50 GiB"]
    ]
  },
  {
    label: "Publishing",
    rows: [
      ["Hosted docs sites", "With a badge", "Custom domains, no badge"],
      ["GitHub Sync", "Public repositories", "Public and private repositories"],
      ["API, SDK, CLI, and MCP", "Included", "Included"]
    ]
  }
];

// Prices and quantities with their units, such as "$12", "50,000", "50K", or "30 days".
const quantityPattern = /(\$?\d[\d,]*(?:K| GiB| days)?)/;

const PlanFeatures: Component<PlanFeaturesProps> = (props) => (
  <>
    <span class={clsx("mt-4", props.inverted ? "text-white/60" : "text-base-400")}>
      {props.label}
    </span>
    <ul class="mt-1.5 flex flex-col gap-0.5 text-base">
      <For each={props.features}>
        {(feature) => (
          <li class="flex items-start gap-2">
            <span
              aria-hidden="true"
              class={clsx(
                "i-lucide:check mt-1 h-4 w-4 shrink-0",
                props.inverted ? "text-white/60" : "text-base-400"
              )}
            />
            {feature}
          </li>
        )}
      </For>
    </ul>
  </>
);
// Split with a capture group, so odd parts are the quantities, bold as in the editor (`prose-bold`).
const ComparisonValue: Component<ComparisonValueProps> = (props) => (
  <For each={props.value.split(quantityPattern)}>
    {(part, index) => {
      return index() % 2 ? <strong class="font-semibold text-base-700">{part}</strong> : part;
    }}
  </For>
);
// As a table in the editor (`.ProseMirror table`), wider than the column, so it scrolls; section rows have only a label.
const PlanComparison: Component = () => (
  <div
    class={clsx(styles.wide, "my-2 overflow-x-auto")}
    role="region"
    aria-label="Plan comparison"
    tabIndex={0}
  >
    <table class={clsx("w-[54rem] table-fixed", tableClass)}>
      <colgroup>
        <col class="w-[18rem]" />
        <col class="w-[18rem]" />
        <col class="w-[18rem]" />
      </colgroup>
      <thead>
        <tr>
          <th>
            <em>Feature</em>
          </th>
          <th>
            <em>Free</em>
          </th>
          <th>
            <em>Pro</em>
          </th>
        </tr>
      </thead>
      <tbody>
        <For each={comparison}>
          {(group) => (
            <>
              <tr>
                <td>
                  <strong class="font-semibold text-base-700">
                    <em>{group.label}</em>
                  </strong>
                </td>
                <td />
                <td />
              </tr>
              <For each={group.rows}>
                {([feature, free, pro]) => (
                  <tr>
                    <td>{feature}</td>
                    <td>
                      <ComparisonValue value={free} />
                    </td>
                    <td>
                      <ComparisonValue value={pro} />
                    </td>
                  </tr>
                )}
              </For>
            </>
          )}
        </For>
      </tbody>
    </table>
  </div>
);

const Pricing: Component = () => {
  return (
    <section id="pricing" aria-label="Plans" class="not-prose relative flex w-full flex-col gap-6">
      <div class="grid gap-4 @3xl:grid-cols-2">
        <div class="flex flex-col rounded-xl border border-base-200 bg-base-0 shadow-[0_0_12px_0px] shadow-gray-900/8 dark:shadow-black/40 p-5 md:px-6">
          <p class="text-2xl font-semibold">Free</p>
          <span class="mt-1 text-base-500">For small teams getting started.</span>
          <div class="align-start mb-4 mt-3 flex items-center gap-3">
            <span class="text-5xl font-bold">
              <span class="text-[75%] opacity-50">$</span>0
            </span>
            <div class="flex flex-col">
              <span class="text-sm leading-tight text-base-500">USD</span>
              <span class="text-sm leading-tight text-base-500">/ month</span>
            </div>
          </div>
          <Button
            link={links.cloudSignUp}
            variant="secondary"
            size="medium"
            class="w-full self-start bg-base-50 text-center"
          >
            Get started
          </Button>
          <PlanFeatures label="Includes:" features={freeFeatures} />
        </div>
        <div>
          {/* The primary button's gradient, outline, and hover shift, as the primary link card. */}
          <div class="flex h-full flex-col rounded-xl bg-gradient-to-tr from-secondary via-primary to-secondary bg-[length:125%_auto] p-5 text-white shadow-md shadow-tertiary/25 outline outline-1 -outline-offset-1 outline-tertiary transition-[background-position] duration-200 ease-out @hover:bg-right md:px-6">
            <p class="text-2xl font-semibold">Pro</p>
            <span class="mt-1 text-white/80">For growing teams and products.</span>
            <div class="align-start mb-4 mt-3 flex items-center gap-3">
              <span class="text-5xl font-bold">
                <span class="text-[75%] opacity-50">$</span>12
              </span>
              <div class="flex flex-col">
                <span class="text-sm leading-tight text-white/80">USD / seat / month</span>
                <span class="text-sm leading-tight text-white/80">Agents never need a seat</span>
              </div>
            </div>
            <a
              href={links.cloudSignUp}
              class="w-full self-start rounded-lg bg-white/20 px-2 py-1 text-center text-white @hover:bg-white/30"
            >
              Get Andesine Pro
            </a>
            <PlanFeatures label="Everything in Free, plus:" features={proFeatures} inverted />
          </div>
        </div>
        <div class="flex flex-col gap-3 rounded-xl border border-base-200 bg-base-0 shadow-[0_0_12px_0px] shadow-gray-900/8 dark:shadow-black/40 p-5 @3xl:col-span-2 @3xl:flex-row @3xl:items-center md:px-6">
          <div class="flex flex-1 flex-col">
            <p class="text-lg font-semibold">Self-hosted</p>
            <span class="text-base-500">
              Open source and free. All Pro features on your own servers.
            </span>
          </div>
          <Button
            link={links.selfHosting}
            variant="secondary"
            size="medium"
            class="flex items-center justify-center gap-1.5 bg-base-50"
          >
            <span aria-hidden="true" class="i-lucide:server h-4 w-4" />
            Host it yourself
          </Button>
        </div>
      </div>
    </section>
  );
};

export { PlanComparison, Pricing };
