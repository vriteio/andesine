import { links } from "../../links";
import { PanelLayout } from "@andesine/components/fragments";
import { type Component, For } from "solid-js";

interface HelpMenuItem {
  icon: string;
  label: string;
  href: string;
}

interface HelpMenuSection {
  label: string;
  items: HelpMenuItem[];
}

const menu: HelpMenuSection[] = [
  {
    label: "Resources",
    items: [
      { icon: "i-lucide:book-open", label: "Documentation", href: links.docs },
      { icon: "i-lucide:square-terminal", label: "API Reference", href: `${links.docs}/api` },
      { icon: "i-lucide:bot", label: "Connect an AI App", href: links.aiAppsDocs }
    ]
  },
  {
    label: "Community",
    items: [
      { icon: "i-tabler:brand-github", label: "Star on GitHub", href: links.repository },
      {
        icon: "i-tabler:messages",
        label: "Join Discussions",
        href: `${links.repository}/discussions`
      }
    ]
  }
];

// Copies the app's help panel, `apps/web/src/pages/workspace/side-panel/help/index.tsx`, with `MenuSection`.
const HelpPanel: Component = () => (
  <PanelLayout title="Help" class="md:flex-1" contentClass="pb-1 overscroll-y-none">
    <div class="flex flex-col gap-3">
      <For each={menu}>
        {(section) => (
          <div class="flex min-w-0 flex-col">
            <span class="ml-1 text-xs leading-normal text-gray-400">{section.label}</span>
            <div class="flex flex-col gap-px">
              <For each={section.items}>
                {(item) => (
                  <a
                    class="text-row group relative flex min-h-7.5 w-full flex-1 select-none items-center gap-1 overflow-hidden rounded-lg pl-0.75 text-left font-medium focus:outline-none @hover:bg-gradient-to-r @hover:from-gray-500/10 @hover:to-transparent"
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
            </div>
          </div>
        )}
      </For>
    </div>
  </PanelLayout>
);

export { HelpPanel };
