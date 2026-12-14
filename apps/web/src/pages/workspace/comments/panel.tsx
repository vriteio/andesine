import { Button, createRef, ToggleGroup } from "@andesine/components";
import { PanelLayout } from "@andesine/components/fragments";
import type { EditorCommentThread } from "@andesine/editor";
import { PeopleContextProvider, ThreadCard } from "@andesine/editor/comments";
import clsx from "clsx";
import { type Component, createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import { useComments } from "./context";
import { CommentsSkeleton } from "./skeleton";
import { ThreadTitle } from "./thread-title";

type CommentsFilter = "open" | "resolved";

const FILTER_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" }
];

const CommentsPanel: Component = () => {
  const { comments, active, activate, activatedInPanel, order, loading, draft, startComment } =
    useComments();
  const [filter, setFilter] = createSignal<CommentsFilter>("open");
  // Title hovered, or chosen with the arrow keys.
  const [selectedThread, setSelectedThread] = createSignal<string | null>(null);
  const [scrollContainer, setScrollContainer] = createRef<HTMLElement | null>(null);
  // Activated from outside; kept in view as the cards move, until the user scrolls.
  const [followedThread, setFollowedThread] = createSignal<string | null>(null);

  let panel: HTMLDivElement | undefined;

  const draftThread = createMemo((): EditorCommentThread | null => {
    const current = draft();

    return (
      current && {
        id: current.threadID,
        anchor: null,
        blockID: null,
        resolved: false,
        quote: current.quote,
        status: "active",
        suggestion: null,
        comments: []
      }
    );
  });
  // Threads without a highlight go last, by start time.
  const threads = createMemo((): EditorCommentThread[] => {
    const positions = new Map(order().map(({ threadID }, index) => [threadID, index]));
    const position = (thread: EditorCommentThread) => positions.get(thread.id) ?? Infinity;
    const started = (thread: EditorCommentThread) => thread.comments[0]?.createdAt ?? "";
    const resolved = filter() === "resolved";

    const newThread = draftThread();
    const draftThreads = newThread ? [newThread] : [];

    return [...(comments()?.threads ?? []), ...draftThreads]
      .filter((thread) => thread.resolved === resolved)
      .sort((a, b) => position(a) - position(b) || started(a).localeCompare(started(b)));
  });
  const threadIDs = createMemo(() => threads().map(({ id }) => id));
  const threadsByID = createMemo(() => new Map(threads().map((thread) => [thread.id, thread])));
  // Only while it's in the shown list.
  const shownActive = () => {
    const threadID = active();

    return threadID && threadsByID().has(threadID) ? threadID : null;
  };
  const hasResolved = createMemo(() => {
    return Boolean(comments()?.threads.some(({ resolved }) => resolved));
  });
  const blocks = createMemo(() => new Map(order().map(({ threadID, block }) => [threadID, block])));
  const focusReply = (threadID: string) => {
    requestAnimationFrame(() => {
      const thread = panel?.querySelector(`[data-comment-panel-thread="${threadID}"]`);

      thread?.querySelector<HTMLElement>(".tiptap")?.focus({ preventScroll: true });
      // The title too, not only the field.
      thread?.scrollIntoView({ block: "nearest" });
    });
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    // Keys on controls, e.g. Resolve, are theirs.
    if (event.target !== panel) return;

    const threadIDsShown = threadIDs();
    const current = threadIDsShown.indexOf(selectedThread() ?? shownActive() ?? "");
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const selected = selectedThread();

    if (step) {
      const start = step > 0 ? -1 : threadIDsShown.length;
      const index = Math.min(
        Math.max((current === -1 ? start : current) + step, 0),
        threadIDsShown.length - 1
      );
      const threadID = threadIDsShown[index];

      event.preventDefault();
      setFollowedThread(null);
      setSelectedThread(threadID ?? null);
      panel
        ?.querySelector(`[data-comment-panel-thread="${threadID}"]`)
        ?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && selected) {
      event.preventDefault();
      activate(selected, true);
      focusReply(selected);
    } else if (event.key === "Escape") {
      setSelectedThread(shownActive());
      activate(null, false);
    }
  };
  const closeFromReply = (threadID: string) => {
    activate(null, false);
    setSelectedThread(threadID);
    panel?.focus();
  };

  createEffect(() => {
    if (!hasResolved()) setFilter("open");
  });
  // Closes the thread once resolved, e.g. by someone else.
  createEffect(
    on(
      () => {
        const threadID = active();
        const thread = comments()?.threads.find(({ id }) => id === threadID);

        return { threadID, resolved: Boolean(thread?.resolved) };
      },
      (current, previous) => {
        const isResolvedNow = previous?.threadID === current.threadID && !previous.resolved;

        if (current.resolved && isResolvedNow) activate(null, false);
      }
    )
  );
  createEffect(
    on(draft, (current, previous) => {
      if (current) {
        setFilter("open");
        activate(current.threadID, true);
        focusReply(current.threadID);
      } else if (previous && active() === previous.threadID) {
        activate(null, false);
      }
    })
  );
  // Follows a thread activated outside, on its tab.
  createEffect(
    on(active, (threadID) => {
      const thread = comments()?.threads.find(({ id }) => id === threadID);

      setFollowedThread(activatedInPanel() ? null : threadID);

      if (thread) setFilter(thread.resolved ? "resolved" : "open");
    })
  );
  // Also on new orders, as the editor may still place the threads.
  createEffect(
    on([followedThread, order], ([threadID]) => {
      if (!threadID) return;

      requestAnimationFrame(() => {
        const card = scrollContainer()?.querySelector(`[data-comment-thread-card="${threadID}"]`);

        card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    })
  );

  return (
    <div
      ref={panel}
      class="relative flex min-h-0 w-full flex-1 outline-none"
      tabindex="-1"
      onKeyDown={handleKeyDown}
      onWheel={() => setFollowedThread(null)}
      onTouchMove={() => setFollowedThread(null)}
      // By path, as opening a thread can remove the target.
      onPointerDown={(event) => {
        const isOnThread = event.composedPath().some((element) => {
          return (
            element instanceof Element &&
            element.matches("[data-comment-panel-thread], [data-comment-menu]")
          );
        });

        setFollowedThread(null);

        if (!isOnThread) activate(null, false);
      }}
      onPointerMove={(event) => {
        const target = event.target instanceof Element ? event.target : null;
        const threadID = target
          ?.closest("[data-comment-thread-title]")
          ?.getAttribute("data-comment-thread-title");

        if (event.pointerType === "mouse") setSelectedThread(threadID ?? null);
      }}
      onPointerLeave={(event) => event.pointerType === "mouse" && setSelectedThread(null)}
    >
      <PanelLayout
        title="Comments"
        class="flex-1"
        contentClass="overflow-x-hidden pb-2"
        scrollRef={setScrollContainer}
        subheader={
          <Show when={hasResolved()}>
            <div class="flex pb-2">
              <ToggleGroup
                value={filter()}
                setValue={(value) => {
                  setFilter(value === "resolved" ? "resolved" : "open");
                  activate(null, false);
                }}
                options={FILTER_OPTIONS}
                wrapperClass="p-0.5 gap-0.5"
                itemClass="px-2 py-0.5 text-sm"
              />
            </div>
          </Show>
        }
      >
        <div class="flex flex-col gap-3">
          <Show when={!loading() && comments()} fallback={<CommentsSkeleton />}>
            {(current) => (
              <For
                each={threadIDs()}
                fallback={
                  <div class="flex flex-col">
                    <Show when={filter() === "open" && current().canComment && startComment()}>
                      {(start) => (
                        <Button
                          class="flex w-full items-center justify-start gap-1 py-0.75 pl-0.75 text-row hover-shade"
                          variant="ghost"
                          size="medium"
                          onClick={() => start()()}
                        >
                          <div class="flex h-6 w-6 items-center justify-center">
                            <div class="i-tabler:message-plus h-5 w-5 text-base-400" />
                          </div>
                          <span class="min-w-0 flex-1 text-left truncate">Add comment</span>
                        </Button>
                      )}
                    </Show>
                    <p class="mx-1 mt-1 text-left text-xs text-base-400">
                      {filter() === "resolved"
                        ? "No resolved comments."
                        : "Select text or a block to comment on it."}
                    </p>
                  </div>
                }
              >
                {(threadID) => (
                  <Show when={threadsByID().get(threadID)}>
                    {(thread) => (
                      <div
                        class={clsx(
                          // Room for the hover shade, taken from the gap.
                          "-mb-1 flex flex-col gap-0.5 rounded-lg pb-1 transition-opacity",
                          // Below the sticky header.
                          hasResolved() ? "scroll-mt-20.5" : "scroll-mt-11.5",
                          shownActive() && shownActive() !== threadID && "opacity-60",
                          selectedThread() === threadID &&
                            "bg-gradient-to-r from-base-500/10 to-transparent"
                        )}
                        data-comment-panel-thread={threadID}
                        // Title presses count as on the card, so a draft isn't dropped.
                        data-comment-thread-card={threadID}
                        onPointerDown={(event) => {
                          const isMenu =
                            event.target instanceof Element &&
                            event.target.closest("[data-comment-menu]");

                          if (!isMenu && active() !== threadID) activate(threadID, true);
                        }}
                      >
                        <ThreadTitle
                          thread={thread()}
                          comments={current()}
                          block={blocks().get(threadID)}
                          opened={active() === threadID}
                          onReopen={() => {
                            setFilter("open");
                            activate(threadID, true);
                          }}
                        />
                        {/* The app's panel is outside the editor's context. */}
                        <PeopleContextProvider value={() => current().people}>
                          <ThreadCard
                            thread={thread()}
                            comments={current()}
                            focused={active() === threadID}
                            autofocus={activatedInPanel()}
                            draft={
                              threadID === draft()?.threadID ? (draft() ?? undefined) : undefined
                            }
                            onEscape={() => closeFromReply(threadID)}
                            hideHeader
                            onPanel
                            fluid
                          />
                        </PeopleContextProvider>
                      </div>
                    )}
                  </Show>
                )}
              </For>
            )}
          </Show>
        </div>
      </PanelLayout>
    </div>
  );
};

export { CommentsPanel };
