import { DropdownArea, DropdownMenu, IconButton, type MenuItem } from "@andesine/components";
import { PanelLayout } from "@andesine/components/fragments";
import clsx from "clsx";
import { For, type ParentComponent, Show } from "solid-js";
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
  menuItems?: MenuItem[];
}

const HELP_ROW_CLASS =
  "group relative flex min-h-7.5 w-full flex-1 select-none items-center gap-1 overflow-hidden rounded-lg pl-0.75 text-left font-medium text-row @hover:bg-gradient-to-r @hover:from-base-500/10 @hover:to-transparent focus:outline-none";

const getHelpMenu = (docsOrigin = "https://andesine.app"): HelpMenuSection[] => [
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

const HelpPanel: ParentComponent<HelpPanelProps> = (props) => {
  // Links keep the browser's menu.
  const opensMenu = ({ target }: Event) => {
    return Boolean(props.menuItems?.length) && !(target as Element).closest("a");
  };

  return (
    <DropdownArea enabled={opensMenu}>
      <PanelLayout
        title="Help"
        titleClass="flex-1"
        headerClass="group/help-header gap-2"
        class="md:flex-1"
        contentClass="pb-1 overscroll-y-none"
        headerActions={
          <Show when={props.menuItems?.length}>
            <DropdownMenu
              title="Help"
              cardProps={{ class: "w-48" }}
              items={[props.menuItems!]}
              mobileSheetDragFromContent={false}
              portal={false}
              trigger={(trigger) => (
                <div
                  class={clsx(
                    (!trigger.opened || trigger.contextMenu) &&
                      "opacity-20 media-mouse:opacity-0 media-mouse:group-hover/help-header:opacity-100"
                  )}
                >
                  <IconButton
                    icon="i-lucide:ellipsis-vertical"
                    variant="ghost"
                    class="@hover:bg-base-200 focus-visible:bg-base-200"
                    aria-label="Help options"
                  />
                </div>
              )}
            />
          </Show>
        }
      >
        <div class="flex flex-col gap-3">
          {props.children}
          <For each={getHelpMenu(props.docsOrigin)}>
            {(section) => (
              <MenuSection label={section.label}>
                <For each={section.items}>
                  {(item) => (
                    <a
                      class={HELP_ROW_CLASS}
                      href={item.href}
                      target={item.href.startsWith("http") ? "_blank" : undefined}
                      rel={item.href.startsWith("http") ? "noreferrer" : undefined}
                    >
                      <div class="flex h-6 w-6 items-center justify-center">
                        <div class={clsx("h-5 w-5 text-base-400", item.icon)} />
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
    </DropdownArea>
  );
};

export { getHelpMenu, HELP_ROW_CLASS, HelpPanel };
