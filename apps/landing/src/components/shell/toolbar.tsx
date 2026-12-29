import { checkSession, signedIn } from "./auth";
import { createRevealingActions, getCollectionMenu, getEntryMenu } from "./explorer-menus";
import { SUB_MENU_CARD_PROPS } from "./explorer-parts";
import {
  buildTree,
  getCollectionNode,
  getEntryNode,
  getPageID,
  getParentIDs,
  setRevealedItem
} from "./explorer-tree";
import { signIn } from "./feature-menu";
import { ShellProviders } from "./shell-providers";
import { links } from "../../links";
import { starFormat } from "../shared/github-stars";
import { Button, IconButton, type MenuItem, Tooltip } from "@andesine/components";
import { BreadcrumbSeparator, ItemBadge, ParentBreadcrumbs } from "@andesine/web/landing";
import {
  createSeed,
  type DraftWorkspace,
  getDraftHref,
  onDraftsChange,
  readWorkspace
} from "./drafts";
import { type Component, createMemo, createSignal, onCleanup, onMount, Show } from "solid-js";

interface ToolbarProps {
  page: string;
  path: string;
  draft?: boolean;
  stars?: number;
}

interface ItemBreadcrumbProps {
  id: string;
  label: string;
  icon: string;
  mounted: boolean;
  items: MenuItem[][];
}

const ItemBreadcrumb: Component<ItemBreadcrumbProps> = (props) => {
  const [menuOpened, setMenuOpened] = createSignal(false);
  const menu = {
    subMenuCardProps: SUB_MENU_CARD_PROPS,
    dropdownOptions: () => props.items,
    menuOpened,
    setMenuOpened
  };

  return (
    <ItemBadge
      label={props.label}
      icon={props.icon}
      menu={props.mounted ? menu : undefined}
      onClick={() => setRevealedItem({ id: props.id })}
    />
  );
};
// Copies the app's toolbar: `apps/web/src/pages/workspace/editor-toolbar.tsx`.
const Toolbar: Component<ToolbarProps> = (props) => {
  const [mounted, setMounted] = createSignal(false);
  const [workspace, setWorkspace] = createSignal<DraftWorkspace>(createSeed());
  const [draftID, setDraftID] = createSignal<string | null>(null);
  const draft = () => workspace().entries.find((entry) => entry.id === draftID());
  const title = (): string => draft()?.title ?? props.page;
  // The explorer hides the drafts of signed-in users.
  const itemID = () => {
    return draft() && !signedIn() ? getDraftHref(draft()!.id) : getPageID(props.path);
  };
  const parents = createMemo(() => {
    const id = itemID();

    if (!id) return [];

    return getParentIDs(buildTree(workspace()), id).map((parentID) => {
      const { label, local } = getCollectionNode(workspace(), parentID);

      return { id: parentID, name: label, local: Boolean(local) };
    });
  });
  const parent = () => parents()[parents().length - 1];

  onMount(() => {
    setMounted(true);
    void checkSession();

    if (!props.draft) return;

    const update = (): void => {
      setWorkspace(readWorkspace());
      setDraftID(new URLSearchParams(location.search).get("draft"));
    };

    update();
    onCleanup(onDraftsChange(update));
  });

  return (
    <ShellProviders>
      <div class="relative z-20 flex h-11 w-full shrink-0 items-center justify-center gap-1 p-2">
        <span class="@container/breadcrumbs mr-4 inline-flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-base-50/2.5 text-base font-medium leading-[1] backdrop-blur-sm">
          <Button
            variant="ghost"
            link={links.pages.home}
            class="flex h-7 w-7 shrink-0 items-center justify-center p-0"
            aria-label="Home"
          >
            <span class="i-andesine:logo h-4 w-4 bg-gradient-to-tr" />
          </Button>
          <Show when={parents().length > 0}>
            <ParentBreadcrumbs
              collections={parents()}
              menuDisabled={!mounted()}
              reveal={(id) => setRevealedItem({ id })}
            >
              <ItemBreadcrumb
                id={parent().id}
                label={parent().name}
                icon="i-lucide:folder"
                mounted={mounted()}
                items={getCollectionMenu(
                  parent().local ? parent().id : null,
                  createRevealingActions(parent().id)
                )}
              />
            </ParentBreadcrumbs>
          </Show>
          <BreadcrumbSeparator />
          <Show
            when={itemID()}
            fallback={
              <Button
                variant="ghost"
                hover={false}
                badge
                class="m-0.5 max-w-64 truncate p-0.5 text-sm"
                title={title()}
              >
                {title()}
              </Button>
            }
          >
            {(id) => (
              <ItemBreadcrumb
                id={id()}
                label={title()}
                icon="i-lucide:file"
                mounted={mounted()}
                items={getEntryMenu(getEntryNode(workspace(), id()), createRevealingActions(id()))}
              />
            )}
          </Show>
          <div class="flex-1" />
        </span>
        <Tooltip content="Star on GitHub" placement="bottom" fixed>
          <Button
            link={links.repository}
            variant="secondary"
            class="flex items-center gap-1 pl-1 pr-2"
            aria-label="Star on GitHub"
          >
            <span aria-hidden="true" class="relative">
              <span class="i-mdi:github block h-5 w-5" />
              <span class="absolute -bottom-0.75 -right-0.75 flex rounded bg-base-100 dark:bg-base-150 p-0.5 backdrop-blur-sm">
                <span class="i-tabler:star-filled h-2 w-2 text-amber-500" />
              </span>
            </span>
            <Show when={props.stars}>{(stars) => starFormat.format(stars())}</Show>
          </Button>
        </Tooltip>
        <IconButton
          variant="primary"
          class="flex-row-reverse gap-1 whitespace-nowrap pr-1.5"
          icon="i-lucide:log-in"
          iconProps={{ class: "h-4.5 w-4.5 opacity-50" }}
          label={signedIn() ? "Open app" : "Sign in"}
          onClick={signIn}
        />
      </div>
    </ShellProviders>
  );
};

export { Toolbar };
