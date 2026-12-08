import { CardStrip, type StripCard } from "../shared/card-strip";
import { GitHubSyncGraphic, HostedSiteGraphic } from "../shared/feature-graphics";
import {
  ElementViewGraphic,
  ExtensionActionsGraphic,
  ExtensionCodeGraphic,
  ExtensionPanelGraphic,
  PDFExportGraphic
} from "../shared/feature-graphics/extensions";
import { Section } from "../shared/section";
import { links } from "../../links";
import { type Component } from "solid-js";

const installable: StripCard[] = [
  {
    title: "Andesine Pages.",
    text: "Publish any collection as a docs site.",
    graphic: HostedSiteGraphic,
    icon: "i-lucide:globe",
    link: links.product.pages
  },
  {
    title: "GitHub Sync.",
    text: "Keep your content in sync with Markdown in your repo.",
    graphic: GitHubSyncGraphic,
    icon: "i-mdi:github",
    link: links.githubSyncDocs
  },
  {
    title: "PDF Export.",
    text: "Export any entry as a styled PDF, with a history of exports.",
    graphic: PDFExportGraphic,
    icon: "i-tabler:file-type-pdf",
    link: links.extensionsDocs
  }
];
const surfaces: StripCard[] = [
  {
    title: "Panels.",
    text: "Add a side panel next to every entry, with your own tools and settings.",
    graphic: ExtensionPanelGraphic
  },
  {
    title: "Element views.",
    text: "Show your own blocks right in the editor, just as your site renders them.",
    graphic: ElementViewGraphic
  },
  {
    title: "Actions and menus.",
    text: "Add commands to blocks, menus, and the toolbar.",
    graphic: ExtensionActionsGraphic
  },
  {
    title: "A backend.",
    text: "Run server code and store data for your extension.",
    graphic: ExtensionCodeGraphic
  }
];

const ExtensionCatalog: Component = () => (
  <Section
    id="extensions-catalog-title"
    title="Ready to install."
    subtitle="Start with the essentials."
  >
    <CardStrip id="extensions-catalog-strip" label="Extensions to install" cards={installable} />
  </Section>
);
const ExtensionSurfaces: Component = () => (
  <Section
    id="extensions-build-title"
    title="Build your own."
    subtitle="Everything an extension can add."
  >
    <CardStrip id="extensions-strip" label="What extensions can add" cards={surfaces} />
  </Section>
);

export { ExtensionCatalog, ExtensionSurfaces };
