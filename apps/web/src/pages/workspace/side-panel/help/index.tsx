import { PanelLayout } from "@andesine/components/fragments";
import { type Component, For } from "solid-js";
import { MenuSection } from "../../../../components/menu-section";

interface HelpMenuItem {
  icon: string;
  label: string;
  href: string;
}

interface HelpMenuSection {
  label: string;
  items: HelpMenuItem[];
}

interface HelpPanelProps {
  /** Where the docs are; empty for relative links on the landing page, which open in the same tab. */
  docsOrigin?: string;
}

const getMenu = (docsOrigin: string): HelpMenuSection[] => [
  {
    label: "Resources",
    items: [
      {
        icon: "i-lucide:book-open",
        label: "Documentation",
        href: `${docsOrigin}/docs`
      },
      {
        icon: "i-lucide:square-terminal",
        label: "API Reference",
        href: `${docsOrigin}/docs/api`
      },
      {
        icon: "i-lucide:bot",
        label: "Connect an AI App",
        href: `${docsOrigin}/docs/ai-agents/connect-an-ai-app/`
      }
    ]
  },
  {
    label: "Community",
    items: [
      {
        icon: "i-tabler:brand-github",
        label: "Star on GitHub",
        href: "https://github.com/vriteio/andesine"
      },
      {
        icon: "i-tabler:messages",
        label: "Join Discussions",
        href: "https://github.com/vriteio/andesine/discussions"
      }
    ]
  }
];

const HelpPanel: Component<HelpPanelProps> = (props) => {
  return (
    <PanelLayout title="Help" class="md:flex-1" contentClass="pb-1 overscroll-y-none">
      <div class="flex flex-col gap-3">
        <For each={getMenu(props.docsOrigin ?? "https://andesine.app")}>
          {(section) => (
            <MenuSection label={section.label}>
              <For each={section.items}>
                {(item) => (
                  <a
                    class="group relative flex min-h-7.5 w-full flex-1 select-none items-center gap-1 overflow-hidden rounded-lg pl-0.75 text-left font-medium text-row @hover:bg-gradient-to-r @hover:from-gray-500/10 @hover:to-transparent focus:outline-none"
                    href={item.href}
                    target={item.href.startsWith("http") ? "_blank" : undefined}
                    rel={item.href.startsWith("http") ? "noreferrer" : undefined}
                  >
                    <div class="flex h-6 w-6 items-center justify-center">
                      <div class={`${item.icon} h-5 w-5 text-gray-400`} />
                    </div>
                    <span class="min-w-0 flex-1 truncate">{item.label}</span>
                  </a>
                )}
              </For>
            </MenuSection>
          )}
        </For>
      </div>
    </PanelLayout>
  );
};

export { HelpPanel };
