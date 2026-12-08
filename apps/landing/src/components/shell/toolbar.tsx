import { openSignUp } from "./sign-up-dialog";
import { ShellProviders } from "./side-panel";
import { collections, type NavigationCollection } from "../../navigation";
import { links } from "../../links";
import { Button, Tooltip } from "@andesine/components";
import { onDraftsChange, readWorkspace } from "./drafts";
import { type Component, createSignal, For, onCleanup, onMount, Show } from "solid-js";

interface ToolbarProps {
  path: string;
  page: string;
  draft?: boolean;
}

const pathOf = (href: string): string => new URL(href, "https://andesine.app").pathname;
// Collection names above the page, as the app's breadcrumbs.
const findCollectionPath = (levels: NavigationCollection[], path: string): string[] | undefined => {
  for (const collection of levels) {
    const hasPage = collection.links?.some((link) => pathOf(link.href) === path);
    const childPath = hasPage ? [] : findCollectionPath(collection.collections ?? [], path);

    if (childPath) return [collection.label, ...childPath];
  }

  return undefined;
};
// Copies the app's toolbar: `apps/web/src/pages/workspace/editor-toolbar.tsx`.
const Toolbar: Component<ToolbarProps> = (props) => {
  const [draftPath, setDraftPath] = createSignal<string[]>([]);
  const items = (): string[] => {
    if (props.draft) return draftPath().length ? draftPath() : [props.page];

    return [...(findCollectionPath(collections, props.path) ?? []), props.page];
  };

  onMount(() => {
    if (!props.draft) return;

    // The draft's collections and title.
    const update = (): void => {
      const id = new URLSearchParams(location.search).get("draft");
      const { collections, entries } = readWorkspace();
      const draft = entries.find((current) => current.id === id);
      const path = draft ? [draft.title] : [];
      const findCollection = (collectionID?: string | null) => {
        return collections.find((collection) => collection.id === collectionID);
      };

      let collection = findCollection(draft?.collectionID);

      while (collection) {
        path.unshift(collection.name);
        collection = findCollection(collection.parentID);
      }

      setDraftPath(path);
    };

    update();
    onCleanup(onDraftsChange(update));
  });

  return (
    <ShellProviders>
      <div class="relative z-20 flex h-11 w-full shrink-0 items-center justify-center gap-1 p-2">
        <span class="mr-4 inline-flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-gray-50/2.5 text-base font-medium leading-[1] backdrop-blur-sm">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center">
            <span class="i-andesine:logo h-4 w-4 bg-gradient-to-tr" />
          </span>
          <For each={items()}>
            {(item) => (
              <>
                <span class="flex h-4 w-2 items-center justify-center text-gray-200">/</span>
                <Button
                  variant="ghost"
                  hover={false}
                  badge
                  class="m-0.5 max-w-64 truncate p-0.5 text-sm"
                  title={item}
                >
                  {item}
                </Button>
              </>
            )}
          </For>
          <div class="flex-1" />
        </span>
        <Tooltip
          content={props.draft ? "Saved in this browser" : "Sign up to edit"}
          placement="bottom"
          fixed
        >
          <Button
            class="hidden min-w-0 items-center md:flex"
            variant="secondary"
            aria-label="Editing mode"
          >
            <div class="flex h-5 w-5 items-center justify-center">
              <div
                class={
                  props.draft
                    ? "i-lucide:hard-drive h-4.5 w-4.5 shrink-0 text-gray-400"
                    : "i-lucide:eye h-4.5 w-4.5 shrink-0 text-gray-400"
                }
              />
            </div>
            <span class="min-w-0 truncate px-1">{props.draft ? "Local draft" : "View only"}</span>
          </Button>
        </Tooltip>
        <Show
          when={props.draft}
          fallback={
            <Button link={links.cloudSignUp} variant="primary">
              Start writing
            </Button>
          }
        >
          <Button variant="primary" onClick={openSignUp}>
            Sign up to keep it
          </Button>
        </Show>
      </div>
    </ShellProviders>
  );
};

export { Toolbar };
