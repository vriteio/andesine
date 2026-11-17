import { links } from "./links";

interface NavigationLink {
  label: string;
  href: string;
}

interface NavigationCollection {
  label: string;
  collections?: NavigationCollection[];
  links?: NavigationLink[];
}

const homeLink: NavigationLink = { label: "Home", href: links.pages.home };
const docsLink: NavigationLink = { label: "Docs", href: links.docs };
// Explorer tree; top-level collections are view-only, Docs opens the Pages site.
const collections: NavigationCollection[] = [
  {
    label: "Andesine",
    links: [
      homeLink,
      { label: "Open source", href: links.pages.openSource },
      { label: "Pricing", href: links.pages.pricing },
      { label: "About", href: links.pages.about }
    ]
  },
  {
    label: "Product",
    collections: [
      {
        label: "Create & publish",
        links: [
          { label: "Editor", href: links.product.editor },
          { label: "Content model", href: links.product.contentModel },
          { label: "Pages", href: links.product.pages }
        ]
      },
      {
        label: "Integrate",
        links: [
          { label: "AI and agents", href: links.product.aiAgents },
          { label: "API & CLI", href: links.product.developers },
          { label: "Extensions", href: links.product.extensions }
        ]
      }
    ]
  },
  {
    label: "Use cases",
    links: [
      { label: "Documentation", href: links.useCases.documentation },
      { label: "Headless CMS", href: links.useCases.headlessCms },
      { label: "Team knowledge base", href: links.useCases.knowledgeBase },
      { label: "Centralized hub", href: links.useCases.centralHub }
    ]
  },
  {
    label: "Help & legal",
    links: [
      { label: "Support", href: links.legal.support },
      { label: "Privacy policy", href: links.legal.privacy },
      { label: "Terms of service", href: links.legal.terms }
    ]
  }
];

export { collections, docsLink, type NavigationCollection, type NavigationLink };
