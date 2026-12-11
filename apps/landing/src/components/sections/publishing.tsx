import { CardGrid } from "../shared/content-blocks";
import { links } from "../../links";
import { type Component } from "solid-js";

const targets = [
  {
    title: "Docs sites",
    text: "Turn any collection into a docs site, with search and AI answers.",
    icon: "i-lucide:globe",
    link: links.product.pages
  },
  {
    title: "Content API",
    text: "Fetch entries and properties into any website or app.",
    icon: "i-tabler:terminal-2",
    link: links.product.developers
  },
  {
    title: "GitHub Sync",
    text: "Markdown or MDX in your repo, synced both ways.",
    icon: "i-mdi:github",
    link: links.product.extensions
  }
];

const Publishing: Component = () => (
  <>
    <h2 id="publishing-title">From editor to product.</h2>
    <p>A docs site, your app, or your repo.</p>
    <CardGrid cards={targets} />
    <p>
      Preview and release through channels, publish any saved version, and export to Markdown or
      MDX.
    </p>
  </>
);

export { Publishing };
