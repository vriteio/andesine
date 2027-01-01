import { type WorkspaceTemplate } from "@andesine/contracts/entities";
import { IconButton } from "@andesine/components";
import { Title } from "@solidjs/meta";
import { useSearchParams } from "@solidjs/router";
import { ORPCError } from "@orpc/client";
import { createMutation } from "@tanstack/solid-query";
import clsx from "clsx";
import { type Component, createEffect, createSignal, For, onCleanup, Show } from "solid-js";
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

const TEMPLATE_CONTENT: Record<WorkspaceTemplate, string[]> = {
  docs: ["A short guide", "Docs with example pages", "Templates for guides and reference pages"],
  knowledge_base: [
    "A short guide",
    "A team handbook with owners and review dates",
    "Processes with step-by-step how-tos"
  ],
  headless_cms: ["A short guide", "A blog with fields for its posts", "A changelog"],
  central_hub: ["A short guide", "Facts about your company", "Rules for your AI tools"],
  guide: ["A short guide", "Examples of collections and schemas"]
};
/** The server adds everything at once, so the progress is an estimate; the last item waits for it. */
const ITEM_DURATION = 800;
// Same look as the content cards of the Pages template.
const cardClass =
  "flex w-full flex-col gap-0.5 rounded-xl border border-base-200 bg-base-0 px-3 py-2.5 text-left shadow-[0_0_12px_0px] shadow-gray-900/8 transition duration-200 ease-out dark:shadow-black/40 @hover:bg-base-100 dark:@hover:bg-base-150 focus-visible:bg-base-100 dark:focus-visible:bg-base-150 outline-none";
const linkClass = "gap-1 inline-flex flex-row-reverse font-medium px-0 -mt-1";

// Asks the admin of a new workspace what they will use Andesine for, and adds its first content.
const WelcomePage: Component = () => {
  const notify = useNotify();
  const [searchParams] = useSearchParams<{ workspaceID?: string }>();
  const [doneCount, setDoneCount] = createSignal(0);

  const workspaceID = (): string | undefined => searchParams.workspaceID;

  const requestContext = () => {
    return { headers: workspaceID() ? { "x-workspace-id": workspaceID()! } : {} };
  };
  const openWorkspace = (): void => window.location.assign(`/${workspaceID() ?? ""}`);

  const templateMutation = createMutation(() => ({
    mutationFn: (template: WorkspaceTemplate) => {
      return client.workspaces.applyTemplate({ template }, { context: requestContext() });
    },
    onSuccess: (content, template) => {
      if (!content) return openWorkspace();

      // Sent once the content is in, so a failed try isn't counted as an answer.
      captureEvent("use_case_answered", {
        use_case: template === "guide" ? "skipped" : template
      });
    },
    onError: (error) => {
      // Another tab already added the first content and sent the answer.
      if (error instanceof ORPCError && error.code === "CONFLICT") return openWorkspace();

      notify({ type: "error", text: "Couldn't add the starter content" });
    }
  }));
  const setupTemplate = (): WorkspaceTemplate | undefined => {
    const isSetup = templateMutation.isPending || templateMutation.isSuccess;

    return isSetup ? templateMutation.variables : undefined;
  };
  const isReady = (): boolean => Boolean(templateMutation.data);
  const getItemState = (index: number): "done" | "active" | "waiting" => {
    if (isReady() || index < doneCount()) return "done";

    return index === doneCount() ? "active" : "waiting";
  };
  const startWorkspace = async (selfGuided: boolean): Promise<void> => {
    captureEvent("onboarding_choice", { choice: selfGuided ? "self_guided" : "guided" });

    if (selfGuided) {
      // Before the workspace opens, or its first prompt could still show.
      await client.assistant.onboarding
        .record({ kind: "self_guided", action: "accepted" }, { context: requestContext() })
        .catch((error: unknown) => console.error("Failed to save the onboarding choice", error));
    }

    openWorkspace();
  };

  createEffect(() => {
    const template = templateMutation.isPending && templateMutation.variables;

    if (!template) return;

    const lastIndex = TEMPLATE_CONTENT[template].length - 1;
    const timer = setInterval(() => {
      setDoneCount((count) => Math.min(count + 1, lastIndex));
    }, ITEM_DURATION);

    setDoneCount(0);
    onCleanup(() => clearInterval(timer));
  });

  return (
    <div class="flex flex-col gap-4">
      <Title>Welcome | Andesine</Title>
      <Show
        when={setupTemplate()}
        fallback={
          <>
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
                      <span aria-hidden="true" class="i-lucide:arrow-right h-4 w-4 text-base-400" />
                    </span>
                    <span class="pl-6.5 text-sm leading-tight text-base-500">
                      {current.description}
                    </span>
                  </button>
                )}
              </For>
            </div>
            <div class="flex flex-col items-start justify-center w-full text-sm text-base-400">
              <span>Something else, or not sure yet?</span>
              <IconButton
                icon="i-lucide:arrow-right"
                variant="link"
                label={() => <span>Skip for now</span>}
                iconProps={{ class: "w-4 h-4" }}
                class={linkClass}
                onClick={() => templateMutation.mutate("guide")}
              />
            </div>
          </>
        }
      >
        {(template) => (
          <>
            <div role="status">
              <span class="text-2xl font-semibold">
                {isReady() ? "Your workspace is ready" : "Setting up your workspace"}
              </span>
              <div class="text-base-400 leading-5 text-sm">
                {isReady() ? "Here is what you start with." : "This takes a few seconds."}
              </div>
            </div>
            {/* The corners of spinning icons would make the page scroll. */}
            <ul class="m-0 flex list-none flex-col gap-2 overflow-hidden p-0">
              <For each={TEMPLATE_CONTENT[template()]}>
                {(item, index) => (
                  <li
                    class={clsx(
                      "flex items-start gap-1.5 leading-6 transition-colors",
                      getItemState(index()) === "done" ? "text-base-700" : "text-base-400"
                    )}
                  >
                    <span
                      aria-hidden="true"
                      class={clsx(
                        "mt-0.5 h-5 w-5 shrink-0",
                        {
                          done: "i-lucide:circle-check bg-gradient-to-tr from-secondary via-primary to-secondary",
                          // Scaled, as its circle is smaller than in the other icons.
                          active: "i-lucide:loader-circle animate-spin [scale:1.11]",
                          waiting: "i-lucide:circle opacity-50"
                        }[getItemState(index())]
                      )}
                    />
                    {item}
                  </li>
                )}
              </For>
            </ul>
            <IconButton
              icon="i-lucide:compass"
              variant="primary"
              size="medium"
              label="Show me around"
              class="w-full flex-row-reverse gap-1"
              iconProps={{ class: "h-4.5 w-4.5 opacity-50" }}
              disabled={!isReady()}
              onClick={() => startWorkspace(false)}
            />
            <div class="flex flex-col items-start justify-center w-full text-sm text-base-400">
              <span>Know your way around?</span>
              <IconButton
                icon="i-lucide:arrow-right"
                variant="link"
                label={() => <span>Skip the tour</span>}
                iconProps={{ class: "w-4 h-4" }}
                class={linkClass}
                disabled={!isReady()}
                onClick={() => startWorkspace(true)}
              />
            </div>
          </>
        )}
      </Show>
    </div>
  );
};

export default WelcomePage;
