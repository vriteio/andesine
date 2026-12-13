import { checkSession, signedIn } from "./auth";
import { openFeature, signIn } from "./feature-menu";
import { ShellProviders } from "./shell-providers";
import { links } from "../../links";
import { starFormat } from "../shared/github-stars";
import { Button, IconButton, Tooltip } from "@andesine/components";
import { onDraftsChange, readWorkspace } from "./drafts";
import { type Component, createSignal, onCleanup, onMount, Show } from "solid-js";

interface ToolbarProps {
  page: string;
  draft?: boolean;
  stars?: number;
}

// Copies the app's toolbar: `apps/web/src/pages/workspace/editor-toolbar.tsx`, with only the page's name.
const Toolbar: Component<ToolbarProps> = (props) => {
  const [draftTitle, setDraftTitle] = createSignal<string>();
  const title = (): string => draftTitle() ?? props.page;

  onMount(() => {
    void checkSession();

    if (!props.draft) return;

    const update = (): void => {
      const id = new URLSearchParams(location.search).get("draft");

      setDraftTitle(readWorkspace().entries.find((entry) => entry.id === id)?.title);
    };

    update();
    onCleanup(onDraftsChange(update));
  });

  return (
    <ShellProviders>
      <div class="relative z-20 flex h-11 w-full shrink-0 items-center justify-center gap-1 p-2">
        <span class="mr-4 inline-flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-base-50/2.5 text-base font-medium leading-[1] backdrop-blur-sm">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center">
            <span class="i-andesine:logo h-4 w-4 bg-gradient-to-tr" />
          </span>
          <span class="flex h-4 w-2 items-center justify-center text-base-200">/</span>
          <Button
            variant="ghost"
            hover={false}
            badge
            class="m-0.5 max-w-64 truncate p-0.5 text-sm"
            title={title()}
          >
            {title()}
          </Button>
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
        <Show
          when={props.draft}
          fallback={
            <IconButton
              variant="primary"
              class="flex-row-reverse gap-1 whitespace-nowrap pr-1.5"
              icon="i-lucide:log-in"
              iconProps={{ class: "h-4.5 w-4.5 opacity-50" }}
              label={signedIn() ? "Open app" : "Sign in"}
              onClick={signIn}
            />
          }
        >
          <Button variant="primary" onClick={() => openFeature("draft")}>
            Sign up to keep it
          </Button>
        </Show>
      </div>
    </ShellProviders>
  );
};

export { Toolbar };
