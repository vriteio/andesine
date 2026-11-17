import styles from "./styles.module.scss";
import {
  ElementView,
  entryClass,
  FaqView,
  FragmentLabel,
  type Property,
  PropertyRow
} from "./entry-blocks";
import { problems } from "../sections/problems";
import { generalFaqItems } from "../sections/faq";
import { FeatureCard } from "../shared/feature-card";
import { ActionButton } from "../shared/action-button";
import { links } from "../../links";
import { Button } from "@andesine/components/primitives";
import { type Component, For, type JSX } from "solid-js";
import clsx from "clsx";

interface WorkspaceLabel {
  title: string;
  text: string;
}

interface HomeEntryProps {
  ribbon?: JSX.Element;
  publishing?: JSX.Element;
}

const workspaceLabels: WorkspaceLabel[] = [
  {
    title: "Properties & schemas.",
    text: "Give every entry fields your apps can trust."
  },
  {
    title: "Custom elements.",
    text: "Callouts, tabs, and your own components, edited in place."
  },
  {
    title: "Extensions.",
    text: "Add panels, element views, and tools for your team."
  }
];
const properties: Property[] = [
  { icon: "i-lucide:toggle-left", label: "Open source", checked: true },
  { icon: "i-lucide:list-collapse", label: "Content", tags: ["Docs", "Knowledge", "Structured"] },
  { icon: "i-lucide:list-collapse", label: "Publish to", tags: ["Pages", "GitHub", "API"] }
];

// The home page as a view-only entry, with only blocks that the editor can show.
const HomeEntry: Component<HomeEntryProps> = (props) => (
  <article aria-labelledby="hero-title" class={clsx(entryClass, "isolate")}>
    {/* Decoration behind the hero, shown only in the pane's margins beside the column. */}
    <div
      class={clsx(
        styles.ribbon,
        "not-prose pointer-events-none absolute left-1/2 top-0 -z-1 h-[30rem] w-[calc(100cqw+5rem)] -translate-x-1/2"
      )}
    >
      {props.ribbon}
    </div>
    {/* The hero breaks the editor's title style on purpose. */}
    <header class="not-prose relative mb-3">
      <h1 id="hero-title" class="text-4xl font-semibold leading-tight md:text-[3.25rem]">
        Your content is everywhere.
        <br />
        <span class="bg-gradient-to-tr bg-clip-text font-bold text-transparent">
          Bring it together.
        </span>
      </h1>
    </header>
    <FragmentLabel label="Summary" />
    <p>
      Docs, knowledge, and structured content in one open-source workspace. Write with your team and
      AI agents, and publish anywhere.
    </p>
    <ElementView class="flex flex-wrap gap-2">
      <Button link={links.cloudSignUp} variant="primary" size="medium" class="px-3">
        Start writing
      </Button>
      <Button
        link={links.repository}
        target="_blank"
        variant="secondary"
        size="medium"
        class="flex items-center gap-1.5 px-3"
      >
        <span aria-hidden="true" class="i-mdi:github h-5 w-5" />
        View on GitHub
      </Button>
    </ElementView>
    <div class="not-prose mt-3 hidden h-4 w-full items-center gap-2 md:flex">
      <span class="text-xs text-gray-300">Properties</span>
      <div class="h-px flex-1 rounded-full bg-gray-200" />
    </div>
    <For each={properties}>{(property) => <PropertyRow {...property} />}</For>
    <FragmentLabel label="Content" />
    <h2>No more workarounds.</h2>
    <p>One place for all of it.</p>
    <ElementView class="grid gap-4 md:grid-cols-2">
      <For each={problems}>
        {(problem) => (
          <a href={problem.link} class="group block h-full">
            <FeatureCard
              title={problem.title}
              text={problem.text}
              graphic={problem.graphic}
              marker={
                <>
                  <span class={clsx(problem.icon, "h-4 w-4 shrink-0 text-tertiary")} />
                  <span class="order-last i-lucide:arrow-up-right h-4 w-4 shrink-0 text-gray-400 transition-colors group-hover:text-tertiary" />
                </>
              }
            />
          </a>
        )}
      </For>
    </ElementView>
    <h2>Write like a doc. Structure like a database.</h2>
    <p>Properties, schemas, and custom elements in one editor. Like this page.</p>
    <ul>
      <For each={workspaceLabels}>
        {(label) => (
          <li>
            <p>
              <strong>{label.title}</strong> {label.text}
            </p>
          </li>
        )}
      </For>
    </ul>
    <h2>From editor to product.</h2>
    <p>
      Your content, delivered through the API. Choose a channel and read published content from your
      website or app. Need files instead? Transform your content and sync it to GitHub.
    </p>
    <ElementView>{props.publishing}</ElementView>
    <h2>A few more answers.</h2>
    <p>Before you start writing.</p>
    <FaqView items={generalFaqItems} />
    <h2>Start your next document.</h2>
    <p>Create in the cloud. Explore the source.</p>
    <ElementView class="grid gap-4 md:grid-cols-2">
      <ActionButton
        primary
        link={links.cloudSignUp}
        icon="i-lucide:pen-line"
        title="Start writing"
        description="Your workspace for docs, guides, and shared knowledge. Ready in the cloud."
      />
      <ActionButton
        link={links.repository}
        icon="i-mdi:github"
        title="Explore on GitHub"
        description="Read the source, self-host Andesine, or help shape what comes next."
      />
    </ElementView>
  </article>
);

export { HomeEntry };
