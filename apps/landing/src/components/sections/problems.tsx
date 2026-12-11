import { CardGrid } from "../shared/content-blocks";
import { links } from "../../links";
import { type Component } from "solid-js";

const useCases = [
  {
    title: "Product docs",
    text: "Write together, and publish a site, sync with Git, or send it to your app.",
    icon: "i-lucide:book-text",
    link: links.useCases.documentation
  },
  {
    title: "Headless CMS",
    text: "Content and data side by side, shaped to your schema.",
    icon: "i-lucide:database",
    link: links.useCases.headlessCms
  },
  {
    title: "Knowledge base",
    text: "You decide who sees what, in groups or one by one.",
    icon: "i-lucide:lightbulb",
    link: links.useCases.knowledgeBase
  },
  {
    title: "Centralized hub",
    text: "One source for your team and your agents.",
    icon: "i-lucide:orbit",
    link: links.useCases.centralHub
  }
];

const Problems: Component = () => (
  <>
    <h2 id="problems-title">No more workarounds.</h2>
    <p>One place for all of it.</p>
    <CardGrid cards={useCases} columns={2} />
  </>
);

export { Problems };
