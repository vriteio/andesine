import { links } from "./links";

interface NavigationLink {
  label: string;
  href: string;
  icon?: string;
}

interface NavigationCollection {
  label: string;
  /** Collapsed in the explorer by default. */
  collapsed?: boolean;
  collections?: NavigationCollection[];
  links?: NavigationLink[];
}

const homeLink: NavigationLink = {
  label: "Home",
  href: links.pages.home,
  icon: "i-lucide:hexagon"
};
const docsLink: NavigationLink = { label: "Docs", href: links.docs, icon: "i-lucide:book-open" };
const githubLink: NavigationLink = {
  label: "Star on GitHub",
  href: links.repository,
  icon: "i-mdi:github"
};
// Explorer tree; top-level collections are view-only, Docs opens the Pages site.
const collections: NavigationCollection[] = [
  {
    label: "Andesine",
    links: [homeLink, { label: "Pricing", href: links.pages.pricing, icon: "i-lucide:credit-card" }]
  },
  {
    label: "Product",
    collections: [
      {
        label: "Create & publish",
        links: [
          { label: "Editor", href: links.product.editor, icon: "i-lucide:files" },
          { label: "Content model", href: links.product.contentModel, icon: "i-tabler:pyramid" },
          { label: "Pages", href: links.product.pages, icon: "i-lucide:globe" }
        ]
      },
      {
        label: "Integrate",
        links: [
          {
            label: "AI and agents",
            href: links.product.aiAgents,
            icon: "i-material-symbols:magic-button-outline"
          },
          { label: "API & CLI", href: links.product.developers, icon: "i-tabler:terminal-2" },
          { label: "Extensions", href: links.product.extensions, icon: "i-tabler:puzzle" }
        ]
      }
    ]
  },
  {
    label: "Use cases",
    links: [
      { label: "Product docs", href: links.useCases.documentation, icon: "i-lucide:book-text" },
      { label: "Headless CMS", href: links.useCases.headlessCms, icon: "i-lucide:database" },
      { label: "Knowledge base", href: links.useCases.knowledgeBase, icon: "i-lucide:lightbulb" },
      { label: "Centralized hub", href: links.useCases.centralHub, icon: "i-lucide:orbit" }
    ]
  },
  {
    label: "Help & legal",
    collapsed: true,
    links: [
      { label: "Support", href: links.legal.support, icon: "i-lucide:life-buoy" },
      { label: "Privacy policy", href: links.legal.privacy, icon: "i-lucide:shield-check" },
      { label: "Terms of service", href: links.legal.terms, icon: "i-lucide:scale" }
    ]
  }
];
const flattenLinks = (items: NavigationCollection[]): NavigationLink[] => {
  return items.flatMap((item) => [...(item.links ?? []), ...flattenLinks(item.collections ?? [])]);
};
// Every page, for the mobile navigation without JavaScript.
const pageLinks = [...flattenLinks(collections), docsLink];

export { collections, docsLink, githubLink, pageLinks, type NavigationCollection };
