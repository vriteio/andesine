import "virtual:uno.css";
import "../styles.scss";
import "./styles.scss";
import type { ExtensionViews } from "@andesine/contracts/extensions";
import {
  DropdownProvider,
  IconButton,
  ShortcutsProvider,
  TooltipProvider
} from "@andesine/components";
import { isSameContent } from "@andesine/document";
import {
  Editor,
  type EditorComments,
  type EditorImages,
  type EditorPeople,
  type EditorProps
} from "@andesine/editor";
import { App, type McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import clsx from "clsx";
import {
  type Component,
  type ComponentProps,
  createMemo,
  createSignal,
  Match,
  onMount,
  Show,
  Switch
} from "solid-js";
import { render } from "solid-js/web";
import { createActiveElementViews } from "#web/components/extensions/element-views";
import { runExtensions } from "#web/components/extensions/run-extensions";
import type { CommentThread } from "#web/lib/data/comments";
import { formatRelativeTime } from "#web/lib/primitives/format";
import {
  BreadcrumbSeparator,
  ItemBadge,
  ParentBreadcrumbs
} from "#web/pages/workspace/breadcrumbs";
import { mapThread } from "#web/pages/workspace/comments/mapping";
import { EditorContentSkeleton } from "#web/pages/workspace/editor/editor-pane-states";
import { REVEAL_PARAM } from "#web/pages/workspace/panel-navigation";

interface EntryData {
  id: string;
  name: string;
  path: string;
  url?: string;
  /** Only for connections with several workspaces. */
  workspace?: { id: string };
  collections: ComponentProps<typeof ParentBreadcrumbs>["collections"] | null;
  content: NonNullable<EditorProps["content"]>;
  images: Record<string, string>;
  people: Record<string, string>;
  threads: CommentThread[];
  extensions: ExtensionViews | null;
  canChange: boolean;
  /** When the image URLs stop working. */
  expiresAt: number;
}

interface EntryBreadcrumbsProps {
  entry: EntryData;
  openURL(url: string): void;
}

type ToolResult = Awaited<ReturnType<App["callServerTool"]>>;

const CONTENT_PADDING = "px-4 py-5";
const CHANGES_NOT_ALLOWED =
  "Changes aren't allowed in this workspace yet. Ask for them in the chat, then try again.";

const applyTheme = ({ theme }: Partial<McpUiHostContext> = {}): void => {
  if (theme) document.documentElement.classList.toggle("dark", theme === "dark");
};
const getText = (result: ToolResult): string | undefined => {
  return result.content.find((item) => item.type === "text")?.text;
};
const checkResult = (result: ToolResult): ToolResult => {
  const text = getText(result);
  const needsPermission = text?.includes("allow_changes");

  if (!result.isError) return result;

  throw new Error(needsPermission ? CHANGES_NOT_ALLOWED : text || "The request failed.");
};
const readEntry = (result: ToolResult): EntryData => {
  const { structuredContent, _meta } = checkResult(result);
  const data: Record<string, unknown> = { ...(structuredContent as object), ..._meta };

  if (!data.content) throw new Error("The AI app sent no content.");

  return data as unknown as EntryData;
};
const getSuggestion = ({ threads }: EntryData, threadID: string) => {
  return threads.find(({ id }) => id === threadID)?.suggestion;
};
const createImages = (urls: EntryData["images"]): EditorImages => {
  return {
    enabled: () => false,
    load: async (assetID) => {
      if (!urls[assetID]) throw new Error("Image is not available");

      return urls[assetID];
    },
    upload: async () => null,
    uploadURL: async () => null,
    attach: async () => {}
  };
};
const EntryBreadcrumbs: Component<EntryBreadcrumbsProps> = (props) => {
  const collections = () => props.entry.collections ?? [];
  const parent = () => collections().at(-1);
  const getCollectionURL = (id: string) => `${props.entry.url}?${REVEAL_PARAM}=${id}`;

  return (
    <Show
      when={props.entry.url && props.entry.collections}
      fallback={
        <span class="min-w-0 flex-1 truncate text-sm text-base-400">{props.entry.path}</span>
      }
    >
      <nav
        class="@container/breadcrumbs flex min-w-0 flex-1 items-center text-base font-medium leading-[1]"
        aria-label="Breadcrumbs"
      >
        <IconButton
          class="shrink-0"
          icon="i-lucide:hexagon"
          variant="ghost"
          aria-label="Open the workspace"
          link={new URL(".", props.entry.url).href}
        />
        <Show when={parent()}>
          {(collection) => (
            <ParentBreadcrumbs
              collections={collections()}
              reveal={(id) => props.openURL(getCollectionURL(id))}
            >
              <ItemBadge
                label={collection().name}
                icon="i-lucide:folder"
                link={getCollectionURL(collection().id)}
              />
            </ParentBreadcrumbs>
          )}
        </Show>
        <BreadcrumbSeparator />
        <ItemBadge label={props.entry.name} icon="i-lucide:file" link={props.entry.url} />
      </nav>
    </Show>
  );
};
const EntryView: Component = () => {
  const app = new App({ name: "Andesine", version: "1.0.0" });
  const decisions: string[] = [];
  const [entry, setEntry] = createSignal<EntryData | null>(null);
  const [error, setError] = createSignal("");
  const [notice, setNotice] = createSignal("");
  const [canCallTools, setCanCallTools] = createSignal(false);
  const [reloading, setReloading] = createSignal(false);
  const elementViews = createActiveElementViews(() => entry()?.extensions?.activeViews);
  const images = createMemo(() => createImages(entry()?.images ?? {}));
  const people: EditorPeople = {
    get: (id) => {
      const name = entry()?.people[id];

      return name ? { id, name } : undefined;
    }
  };
  const comments = createMemo((): EditorComments => {
    const canChange = canCallTools() && Boolean(entry()?.canChange);
    const threads = (entry()?.threads ?? []).map((thread) => {
      const mapped = mapThread(thread, {
        getMemberName: (id) => people.get(id ?? "")?.name ?? "Member",
        isOwn: () => false,
        canResolve: false
      });

      // Text anchors need the shared document, so suggestions go by their blocks.
      return { ...mapped, anchor: null };
    });

    return {
      threads,
      people,
      canComment: false,
      canResolve: canChange,
      canApply: canChange,
      showSuggestions: true,
      authorName: "",
      create: async () => {},
      reply: async () => {},
      update: async () => {},
      remove: async () => {},
      reopen: async () => {},
      setApplied: async () => {},
      apply: (threadID) => decide("apply_suggestion", threadID),
      resolve: (threadID) => decide("resolve_comment", threadID),
      formatTime: formatRelativeTime
    };
  });

  const callTool = async (name: string, input: Record<string, string>): Promise<ToolResult> => {
    const workspace = entry()?.workspace?.id;

    return checkResult(
      await app.callServerTool({ name, arguments: { ...(workspace && { workspace }), ...input } })
    );
  };
  const showErrors = async (action: () => Promise<void>): Promise<void> => {
    setNotice("");

    try {
      await action();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    }
  };
  const fetchEntry = async (): Promise<EntryData> => {
    const result = await callTool("reload_entry_view", { entry: entry()!.id });

    return JSON.parse(getText(result) ?? "") as EntryData;
  };
  const updateEntry = (next: EntryData): void => {
    const scroller = document.querySelector("[data-editor-scrollable-container]");
    const top = scroller?.scrollTop ?? 0;

    setEntry(next);
    requestAnimationFrame(() => scroller?.scrollTo({ top }));
  };
  const loadEntry = async (): Promise<void> => updateEntry(await fetchEntry());
  const reload = async (): Promise<void> => {
    setReloading(true);
    await showErrors(loadEntry);
    setReloading(false);
  };
  /** Chats opened again later show the saved result. */
  const reloadExpired = (): void => {
    const isExpired = Date.now() > (entry()?.expiresAt ?? Infinity);

    if (canCallTools() && isExpired) void reload();
  };
  /** Authors can edit a suggestion after the view shows it. */
  const checkSuggestion = async (thread: string): Promise<void> => {
    // Before the load, as a reload can replace the entry meanwhile.
    const shown = getSuggestion(entry()!, thread);
    const latest = await fetchEntry();

    if (isSameContent(getSuggestion(latest, thread), shown)) return;

    updateEntry(latest);
    throw new Error("The suggestion changed or was closed. Check the entry before you try again.");
  };
  /** Runs only on a click, as AI apps don't ask before a view calls a tool. */
  const decide = (tool: "apply_suggestion" | "resolve_comment", thread: string): Promise<void> => {
    return showErrors(async () => {
      if (tool === "apply_suggestion") await checkSuggestion(thread);

      await callTool(tool, { thread }).catch((error: Error) => {
        // Some AI apps replace the server's errors, which start with a code.
        const isServerError =
          error.message === CHANGES_NOT_ALLOWED || /^[A-Z][A-Z_]+: /.test(error.message);

        if (isServerError || !entry()?.workspace) throw error;

        throw new Error(
          `${error.message} If changes aren't allowed in this workspace yet, ask for them in the chat, then try again.`
        );
      });

      decisions.push(`${tool === "apply_suggestion" ? "applied" : "rejected"} ${thread}`);

      const text = `In the view of ${entry()!.path}, the person decided on suggestions: ${decisions.join(", ")}.`;

      app.updateModelContext({ content: [{ type: "text", text }] }).catch(() => {});
      await loadEntry().catch(() => {
        throw new Error("Saved, but the view couldn't reload. Select Reload.");
      });
    });
  };
  // The view's frame can't open links itself, so the AI app does.
  const openURL = (url: string): void => {
    app.openLink({ url }).catch(() => window.open(url, "_blank", "noopener,noreferrer"));
  };
  const openLink = (event: MouseEvent): void => {
    const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
    const target = anchor?.getAttribute("href")?.replace(/^entry:/, "");
    const url = target ? URL.parse(target, entry()?.url)?.href : null;

    if (!anchor) return;

    event.preventDefault();
    event.stopPropagation();

    if (url) openURL(url);
  };

  runExtensions(
    () => entry()?.extensions?.runtime,
    () => entry()?.extensions?.configurations
  );
  onMount(async () => {
    app.addEventListener("toolresult", (result) => {
      try {
        setEntry(readEntry(result));
        reloadExpired();
      } catch (error) {
        setError((error as Error).message);
      }
    });
    app.addEventListener("toolcancelled", () => setError("The request was stopped."));
    app.addEventListener("hostcontextchanged", applyTheme);
    document.addEventListener("click", openLink, true);

    try {
      await app.connect();
      applyTheme(app.getHostContext());
      setCanCallTools(Boolean(app.getHostCapabilities()?.serverTools));
      reloadExpired();
    } catch {
      setError("The view couldn't connect to the AI app.");
    }
  });

  return (
    <Switch fallback={<EditorContentSkeleton class={clsx(CONTENT_PADDING, "!bg-transparent")} />}>
      <Match when={error()}>
        <div class={CONTENT_PADDING}>
          <h1 class="text-2xl font-semibold">Can't show the entry</h1>
          <p class="mt-1 text-sm text-base-400">{error()}</p>
        </div>
      </Match>
      <Match when={entry()}>
        {(current) => (
          <div class="flex h-full flex-col">
            <div class="flex items-center gap-2 border-b border-base-200 px-4 py-2">
              <EntryBreadcrumbs entry={current()} openURL={openURL} />
              <Show when={canCallTools()}>
                <IconButton
                  class="shrink-0"
                  icon="i-lucide:rotate-cw"
                  variant="ghost"
                  aria-label="Reload"
                  loading={reloading()}
                  onClick={reload}
                />
              </Show>
              <Show when={current().url}>
                <IconButton
                  class="shrink-0"
                  icon="i-lucide:external-link"
                  iconProps={{ class: "text-base-400" }}
                  label="Open in Andesine"
                  link={current().url}
                  text="base"
                />
              </Show>
            </div>
            <Show when={notice()}>
              <p
                class="whitespace-pre-wrap border-b border-base-200 px-4 py-2 text-sm text-red-600 dark:text-red-400"
                role="alert"
              >
                {notice()}
              </p>
            </Show>
            <div class="min-h-0 flex-1">
              <Editor
                // The buttons of the suggestions are to the right of the text.
                class={clsx(CONTENT_PADDING, current().threads.length && "!pr-12")}
                content={current().content}
                images={images()}
                people={people}
                comments={comments()}
                elementViews={elementViews}
                editable={false}
              />
            </div>
          </div>
        )}
      </Match>
    </Switch>
  );
};

render(
  () => (
    <TooltipProvider>
      <DropdownProvider>
        <ShortcutsProvider>
          <EntryView />
        </ShortcutsProvider>
      </DropdownProvider>
    </TooltipProvider>
  ),
  document.getElementById("app")!
);
