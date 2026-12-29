import { type WorkspaceTemplate } from "@andesine/contracts/entities";
import { IconButton } from "@andesine/components";
import { Title } from "@solidjs/meta";
import { useSearchParams } from "@solidjs/router";
import { ORPCError } from "@orpc/client";
import { createMutation } from "@tanstack/solid-query";
import clsx from "clsx";
import { type Component, For } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { captureEvent } from "#web/lib/analytics";
import { client } from "#web/lib/api";

interface UseCase {
  value: WorkspaceTemplate;
  label: string;
  description: string;
  icon: string;
}

// Same use cases and icons as the landing page navigation.
const USE_CASES: UseCase[] = [
  {
    value: "docs",
    label: "Product docs",
    description: "Docs for your product, API, or developers.",
    icon: "i-lucide:book-text"
  },
  {
    value: "knowledge_base",
    label: "Knowledge base",
    description: "Team knowledge, guides, and how-tos.",
    icon: "i-lucide:lightbulb"
  },
  {
    value: "headless_cms",
    label: "Headless CMS",
    description: "Blogs, changelogs, and app content.",
    icon: "i-lucide:database"
  },
  {
    value: "central_hub",
    label: "Centralized hub",
    description: "Facts and rules for your apps and agents.",
    icon: "i-lucide:orbit"
  }
];

// Same look as the content cards of the Pages template.
const cardClass =
  "flex w-full flex-col gap-0.5 rounded-xl border border-base-200 bg-base-0 px-3 py-2.5 text-left shadow-[0_0_12px_0px] shadow-gray-900/8 transition duration-200 ease-out dark:shadow-black/40 @hover:bg-base-100 dark:@hover:bg-base-150 focus-visible:bg-base-100 dark:focus-visible:bg-base-150 outline-none disabled:opacity-70";
const linkClass = "gap-1 inline-flex font-medium px-0 -mt-1";

// Asks the admin of a new workspace what they will use Andesine for, and adds its first content.
const WelcomePage: Component = () => {
  const notify = useNotify();
  const [searchParams] = useSearchParams<{ workspaceID?: string }>();

  const workspaceID = (): string | undefined => searchParams.workspaceID;

  const openWorkspace = (): void => window.location.assign(`/${workspaceID() ?? ""}`);
  // Sent once the content is in, so a failed try isn't counted as an answer.
  const finish = (template: WorkspaceTemplate): void => {
    const useCase = template === "guide" ? "skipped" : template;

    captureEvent("use_case_answered", { use_case: useCase });
    openWorkspace();
  };

  const templateMutation = createMutation(() => ({
    mutationFn: (template: WorkspaceTemplate) => {
      const headers = workspaceID() ? { "x-workspace-id": workspaceID()! } : {};

      return client.workspaces.applyTemplate({ template }, { context: { headers } });
    },
    onSuccess: (content, template) => (content ? finish(template) : openWorkspace()),
    onError: (error) => {
      // Another tab already added the first content and sent the answer.
      if (error instanceof ORPCError && error.code === "CONFLICT") return openWorkspace();

      notify({ type: "error", text: "Couldn't add the starter content" });
    }
  }));
  const isApplying = (template: WorkspaceTemplate): boolean => {
    return templateMutation.isPending && templateMutation.variables === template;
  };

  return (
    <div class="flex flex-col gap-4">
      <Title>Welcome | Andesine</Title>
      <div>
        <span class="text-2xl font-semibold">What is this workspace for?</span>
        <div class="text-base-400 leading-5 text-sm">
          Pick one to get a starter template with a short guide.
        </div>
      </div>
      <div class="flex flex-col gap-2.5">
        <For each={USE_CASES}>
          {(current) => (
            <button
              type="button"
              class={cardClass}
              disabled={templateMutation.isPending}
              onClick={() => templateMutation.mutate(current.value)}
            >
              <span class="flex items-center gap-1.5 font-semibold text-base-900">
                <span
                  aria-hidden="true"
                  class={clsx(
                    "h-5 w-5 shrink-0 bg-gradient-to-tr from-secondary via-primary to-secondary",
                    current.icon
                  )}
                />
                {current.label}
                <span
                  aria-hidden="true"
                  class={clsx(
                    "h-4 w-4 text-base-400",
                    isApplying(current.value)
                      ? "i-lucide:loader-circle animate-spin"
                      : "i-lucide:arrow-right"
                  )}
                />
              </span>
              <span class="pl-6.5 text-sm leading-tight text-base-500">{current.description}</span>
            </button>
          )}
        </For>
      </div>
      <div class="flex flex-col items-start justify-center w-full text-sm text-base-400">
        <span>Something else, or not sure yet?</span>
        <IconButton
          icon={isApplying("guide") ? "i-svg-spinners:ring-resize" : "i-lucide:arrow-right"}
          variant="link"
          label={() => <span>{isApplying("guide") ? "Setting up" : "Skip for now"}</span>}
          iconProps={{ class: "w-4 h-4" }}
          class={clsx(linkClass, !isApplying("guide") && "flex-row-reverse")}
          aria-busy={isApplying("guide")}
          disabled={templateMutation.isPending}
          onClick={() => templateMutation.mutate("guide")}
        />
      </div>
    </div>
  );
};

export default WelcomePage;
