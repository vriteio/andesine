import { SearchAnswer } from "./search/search-answer";
import { SearchNotice, SearchResults, SearchSkeleton } from "./search/search-results";
import { links } from "../../links";
import type { WebMCPContext } from "@andesine/pages/webmcp";
import {
  type Answer,
  type AnswerClient,
  createAnswerClient,
  createSearchClient,
  type SearchClient,
  type SearchGroup,
  type SearchItem
} from "@andesine/pages/client";
import { createSearchPalette } from "@andesine/ui/solid";
import { Dialog, IconButton, Input, ScrollShadow, Tooltip } from "@andesine/components";
import clsx from "clsx";
import {
  type Component,
  createEffect,
  createSignal,
  createUniqueId,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch
} from "solid-js";

interface DocsClients {
  search: SearchClient;
  answers?: AnswerClient;
}

interface DocsSearchProps {
  answers: boolean;
}

let clients: Promise<DocsClients> | undefined;

// The docs site's search context, as its WebMCP tools load it; a failed load is retried on the next search.
const loadClients = (): Promise<DocsClients> => {
  clients ??= (async () => {
    const url = new URL("_andesine/webmcp.json", new URL(`${links.docs}/`, location.href));
    const response = await fetch(url);
    const { search } = (await response.json()) as WebMCPContext;

    if (!search) throw new Error("The docs have no search.");

    return {
      search: createSearchClient(search),
      answers: search.answers && createAnswerClient(search.answers)
    };
  })().catch((error: unknown) => {
    clients = undefined;
    throw error;
  });

  return clients;
};
// The docs site's palette (`packages/templates/pages/src/components/search`) in the app's search dialog.
const DocsSearch: Component<DocsSearchProps> = (props) => {
  const [results, setResults] = createSignal<HTMLElement | null>(null);
  const id = createUniqueId();
  // Without the docs, e.g. in development, searches show that search is unavailable.
  const palette = createSearchPalette<SearchGroup[], SearchItem, Answer>({
    search: async (query, signal) => (await loadClients()).search.search(query, signal),
    items: (groups) => groups.flatMap((group) => group.items),
    ask: props.answers
      ? async (...input) => (await loadClients()).answers!.ask(...input)
      : undefined
  });
  const { search, answer, navigation } = palette;
  const hasResults = (): boolean => {
    return (search.results() ?? []).some((group) => group.items.length || group.error);
  };
  const hasActiveOption = (): boolean => {
    const hasOptions = palette.items().length > 0 || palette.canAsk();

    return !palette.showingAnswer() && search.status() !== "loading" && hasOptions;
  };

  // As the app's search dialog, the input takes focus on open.
  createEffect(() => {
    if (palette.open()) queueMicrotask(() => palette.input()?.focus());
  });
  // As the docs' dialog, Escape closes it; the dialog stops keys from reaching delegated handlers.
  onMount(() => {
    const close = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && palette.open()) palette.setOpen(false);
    };

    document.addEventListener("keydown", close, true);
    onCleanup(() => document.removeEventListener("keydown", close, true));
  });

  return (
    <Dialog
      opened={palette.open()}
      onOverlayClick={() => palette.setOpen(false)}
      backdrop={false}
      size="xlarge"
      cardClass="max-h-[80dvh] p-1 gap-2"
      wrapperClass="absolute top-[10dvh]"
      aria-label="Search documentation"
    >
      <div class="flex min-h-0 w-full flex-1 flex-col gap-2">
        <div
          class={clsx(
            "flex shrink-0 items-center gap-1 px-1 pt-1",
            // Without results, equal space below keeps the input centered in the card.
            search.status() === "idle" && !palette.showingAnswer() && "pb-1"
          )}
        >
          <Input
            color="base"
            variant="solid"
            ref={palette.inputRef}
            value={search.query()}
            setValue={search.setQuery}
            placeholder={answer ? "Search docs or ask a question" : "Search docs"}
            aria-label="Search query"
            maxLength={500}
            onKeyDown={palette.onInputKeyDown}
            role={palette.showingAnswer() ? undefined : "combobox"}
            class="min-w-0 flex-1 bg-transparent focus:shadow-none"
            aria-autocomplete={palette.showingAnswer() ? undefined : "list"}
            aria-controls={palette.showingAnswer() ? undefined : `${id}-results`}
            aria-expanded={palette.showingAnswer() ? undefined : palette.open()}
            aria-activedescendant={hasActiveOption() ? `${id}-${navigation.active()}` : undefined}
          />
          <Tooltip content="Close">
            <IconButton
              icon="i-lucide:x"
              variant="ghost"
              aria-label="Close search"
              onClick={() => palette.setOpen(false)}
            />
          </Tooltip>
        </div>
        <Show when={search.status() !== "idle" || palette.showingAnswer()}>
          <div class="relative flex min-h-0 flex-1 overflow-hidden">
            <ScrollShadow scrollableContainerRef={results} />
            <div
              id={`${id}-results`}
              ref={(element) => {
                palette.resultsRef(element);
                setResults(element);
              }}
              role={palette.showingAnswer() ? "region" : "listbox"}
              aria-label={palette.showingAnswer() ? "AI answer" : "Search results"}
              aria-busy={search.status() === "loading" || answer?.pending()}
              class="relative z-0 flex min-h-0 w-full flex-1 flex-col overflow-y-auto scrollbar-sheet px-1 pb-1 md:max-h-[min(60dvh,32rem)]"
            >
              <Switch>
                <Match when={palette.showingAnswer() && answer}>
                  {(conversation) => (
                    <SearchAnswer
                      turns={conversation().turns()}
                      onOpen={() => palette.setOpen(false)}
                    />
                  )}
                </Match>
                <Match when={search.status() === "loading"}>
                  <SearchSkeleton />
                </Match>
                <Match when={search.status() === "error"}>
                  <SearchNotice
                    danger
                    icon="i-lucide:triangle-alert"
                    label="Search is unavailable"
                    sublabel="Check your connection and try again"
                  />
                </Match>
                <Match when={hasResults() || palette.canAsk()}>
                  <SearchResults
                    id={id}
                    groups={search.results() ?? []}
                    query={search.query().trim()}
                    active={navigation.active()}
                    indexOf={(item) => palette.items().indexOf(item)}
                    ask={
                      palette.canAsk()
                        ? {
                            index: palette.items().length,
                            followUp: Boolean(answer?.turns().length),
                            onAsk: palette.askQuery
                          }
                        : undefined
                    }
                    onActivate={navigation.setActive}
                    onOpen={() => palette.setOpen(false)}
                  />
                </Match>
                <Match when={!hasResults() && !palette.canAsk()}>
                  <SearchNotice
                    icon="i-tabler:search-off"
                    label="No results"
                    sublabel="Try a different search query"
                  />
                </Match>
              </Switch>
            </div>
          </div>
        </Show>
      </div>
    </Dialog>
  );
};
// Shows once the docs' search context loads or fails, so an open search isn't replaced.
const SearchDialog: Component = () => {
  const [answers, setAnswers] = createSignal<boolean>();

  onMount(() => {
    loadClients()
      .then((clients) => setAnswers(Boolean(clients.answers)))
      .catch(() => setAnswers(false));
  });

  return (
    <Show when={answers() !== undefined}>
      <DocsSearch answers={answers()!} />
    </Show>
  );
};

export { SearchDialog };
