import { CardGrid, Checklist, Steps } from "../shared/content-blocks";
import type { FAQItem } from "./faq";
import { links } from "../../links";
import { type Component } from "solid-js";

const extensionsFaq: FAQItem[] = [
  {
    question: "What can an extension add?",
    answer: "Custom blocks, block actions, side panels, settings, and a backend that gets webhooks."
  },
  {
    question: "Is an extension safe to install?",
    answer: "Its views run in a sandbox, and admins grant each permission."
  },
  {
    question: "Who can use my extension?",
    answer:
      "You publish it to the Andesine registry with a pull request. Then any workspace can install it."
  },
  {
    question: "Do extensions cost extra?",
    answer: "No. You can install them on every plan."
  }
];
const ExtensionCatalog: Component = () => (
  <>
    <h2 id="extension-catalog-title">Ready to install.</h2>
    <p>Start with the essentials.</p>
    <CardGrid
      cards={[
        {
          title: "Andesine Pages",
          text: "Publish any collection as a docs site.",
          icon: "i-lucide:globe",
          link: links.product.pages
        },
        {
          title: "GitHub Sync",
          text: "Keep content in sync with Markdown in your repo.",
          icon: "i-mdi:github",
          link: links.githubSyncDocs
        },
        {
          title: "PDF Export",
          text: "Export any entry as a styled PDF.",
          icon: "i-tabler:file-type-pdf",
          link: links.extensionsDocs
        }
      ]}
    />
  </>
);
const ExtensionSurfaces: Component = () => (
  <>
    <h2 id="extension-surfaces-title">Build your own.</h2>
    <p>Everything an extension can add.</p>
    <Checklist
      items={[
        "Side panels next to every entry.",
        "Your own blocks, shown as your site renders them.",
        "Commands in blocks, menus, and the toolbar.",
        "Server code and storage for your extension."
      ]}
    />
  </>
);

const ExtensionStart: Component = () => (
  <>
    <h2 id="extension-start-title">From idea to registry.</h2>
    <Steps
      steps={[
        { title: "Create", text: "`npx andesine extensions init`" },
        {
          title: "Develop",
          text: "On a local Andesine instance, `npx andesine extensions dev` reloads it as you work."
        },
        {
          title: "Build",
          text: "`npx andesine extensions build` checks the manifest and builds it."
        },
        {
          title: "Publish",
          text: "Open a pull request to the extension registry. Then any workspace can install it."
        }
      ]}
    />
  </>
);

export { extensionsFaq, ExtensionCatalog, ExtensionStart, ExtensionSurfaces };
