import {
  createDebounced,
  createRef,
  createScrollShadowController,
  Dialog,
  Dropdown,
  IconButton,
  Input,
  ScrollShadow,
  Tooltip,
  useShortcuts
} from "@andesine/components";
import { createMediaQuery } from "@solid-primitives/media";
import { createAsync, useNavigate, useSearchParams } from "@solidjs/router";
import clsx from "clsx";
import {
  type Component,
  createEffect,
  createMemo,
  createSignal,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch
} from "solid-js";
import { useConversation } from "#web/context/conversation";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import { captureEvent } from "#web/lib/analytics";
import { client } from "#web/lib/api";
import { conversationsQuery, currentSearchQuery, type SearchPropertyFilter } from "#web/lib/data";
import { ASSISTANT_PROFILE } from "#web/lib/data/people";
import type { SearchNavigationState } from "#web/lib/search-navigation";
import { withWorkspacePanelParams } from "../panel-navigation";
import { setCreatedItemIDs } from "../side-panel/explorer/explorer-view";
import {
  type Command,
  matchesQuery,
  type PaletteOption,
  runAssistantCommand,
  searchCommands,
  useCommands
} from "./commands";
import { Conversation, ConversationTitle, DeleteConversationDialog } from "./conversation";
import { Composer } from "./conversation/composer";
import { getCreatedItems } from "./conversation/turns";
import { useSendRequest } from "./conversation/use-send-request";
import { PaletteItems, PaletteLabel, toConversationOption } from "./palette-items";
import {
  AddSearchFilter,
  getSearchPropertyFilters,
  type PropertyFilterDraft,
  SearchFilters
} from "./search/filters";
import { SearchResultNotice, SearchResults, SearchResultsSkeleton } from "./search/results";
import { type EntryResult, mergeResults, useTitleMatches } from "./search/use-title-matches";

interface PaletteMode {
  label: string;
  icon: string;
  placeholder: string;
}
interface SearchRequest {
  filters: SearchPropertyFilter[];
  query: string;
  workspaceID: string;
}
interface SearchResponse {
  error?: true;
  request?: SearchRequest;
  results: EntryResult[];
}

type PaletteScope = "commands" | "assistant" | "entries";

const SCOPE_PREFIXES: Partial<Record<string, PaletteScope>> = {
  ">": "commands",
  "?": "assistant",
  "/": "entries"
};
const MODES: Record<PaletteScope, PaletteMode> = {
  commands: {
    label: "Commands only",
    icon: "i-lucide:square-chevron-right",
    placeholder: "Run a command"
  },
  assistant: {
    label: `${ASSISTANT_PROFILE.name} and conversations only`,
    icon: "i-andesine:ande",
    placeholder: `Ask ${ASSISTANT_PROFILE.name} or find a conversation`
  },
  entries: { label: "Entries only", icon: "i-tabler:search", placeholder: "Search entries" }
};
const EMPTY_SEARCH_RESPONSE: SearchResponse = { results: [] };
const MAX_CONVERSATIONS = 3;
const ASK_ITEM_ID = "ask";
// Shows the skeleton only for slow searches.
const SKELETON_DELAY = 500;
const RESULTS_BOTTOM_PADDING = 4;
/** In pixels, and as a part of the window. */
const MAX_RESULTS_HEIGHT = { search: [512, 60], conversation: [640, 65] };
// Longer than the height transition.
const RESIZE_DURATION = 200;

/** Every word must match, so more words find nothing either, except to fix a typo. */
const isNarrowerRequest = (request: SearchRequest, emptyRequest?: SearchRequest): boolean => {
  if (!emptyRequest || !request.query.startsWith(emptyRequest.query)) return false;

  const addsWords = request.query.slice(emptyRequest.query.length).includes(" ");
  const isSameScope =
    request.workspaceID === emptyRequest.workspaceID &&
    JSON.stringify(request.filters) === JSON.stringify(emptyRequest.filters);

  return addsWords && isSameScope;
};
const SearchDialog: Component = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const palette = usePalette();
  const conversation = useConversation();
  const registerShortcuts = useShortcuts();
  const { subscribeToUpdates, workspaceID } = useWorkspace();
  const md = createMediaQuery("(min-width: 768px)");
  const [inputRef, setInputRef] = createRef<HTMLInputElement | null>(null);
  const [composerRef, setComposerRef] = createRef<HTMLElement | null>(null);
  const [resultsRef, setResultsRef] = createRef<HTMLDivElement>(null!);
  const shownItemIDs = new Set<string>();
  const [query, setQuery] = createSignal("");
  const [scope, setScope] = createSignal<PaletteScope>();
  const [filterDrafts, setFilterDrafts] = createSignal<PropertyFilterDraft[]>([]);
  const [command, setCommand] = createSignal<Command>();
  const [commandInput, setCommandInput] = createSignal("");
  const [selectedIndex, setSelectedIndex] = createSignal(0);
  const [requestPending, setRequestPending] = createSignal(false);
  const [latestRequestID, setLatestRequestID] = createRef(0);
  const [emptyRequest, setEmptyRequest] = createRef<SearchRequest | undefined>(undefined);
  const [followAnswer, setFollowAnswer] = createRef(true);
  const [lastScrollTop, setLastScrollTop] = createRef(0);
  const [commandRun, setCommandRun] = createRef(false);
  const [searchSlow, setSearchSlow] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [menuMount, setMenuMount] = createSignal<HTMLElement>();
  const scrollShadowController = createScrollShadowController();
  const isShown = (part: PaletteScope) => !scope() || scope() === part;
  const normalizedQuery = () => query().trim();
  const canAsk = () => palette.available() && isShown("assistant") && Boolean(normalizedQuery());
  const activeFilters = createMemo(() => getSearchPropertyFilters(filterDrafts()));
  const searchRequest = createMemo<SearchRequest>(() => ({
    filters: activeFilters(),
    query: isShown("entries") ? normalizedQuery() : "",
    workspaceID: workspaceID()
  }));
  const getCommands = useCommands();
  const sendRequest = useSendRequest();
  const view = () => (command() ? "command" : palette.conversing() ? "conversation" : "search");
  const conversations = createAsync(
    async () => {
      return palette.opened() && palette.available() ? conversationsQuery(workspaceID()) : [];
    },
    { initialValue: [] }
  );
  const allCommands = createMemo((current: Command[]) => {
    return palette.opened() ? getCommands().filter(({ hidden }) => !hidden) : current;
  }, []);
  const isFiltering = () => !scope() && filterDrafts().length > 0;
  const commands = createMemo((): Command[] => {
    if (!isShown("commands") || isFiltering()) return [];

    return normalizedQuery() ? searchCommands(allCommands(), normalizedQuery()) : allCommands();
  });
  const conversationItems = createMemo((current: PaletteOption[]): PaletteOption[] => {
    if (!palette.opened()) return current;
    if (!isShown("assistant") || isFiltering()) return [];

    return conversations.latest
      .filter(({ title, preview }) => {
        return matchesQuery({ label: title, keywords: preview }, normalizedQuery());
      })
      .slice(0, scope() ? undefined : MAX_CONVERSATIONS)
      .map(toConversationOption);
  }, []);
  const optionItems = createMemo((items: PaletteOption[]): PaletteOption[] => {
    if (!palette.opened()) return items;

    const current = command();
    const options = current?.input?.options?.();

    if (!current) return [];

    if (!options) {
      const disabled = !current.input?.optional && !commandInput().trim();

      return [{ id: "confirm", label: "Confirm", icon: current.icon, disabled }];
    }

    return options.filter((option) => matchesQuery(option, commandInput().trim()));
  }, []);
  const debouncedSearchRequest = createDebounced(searchRequest, 100);
  const getRequestKey = (request?: SearchRequest) => JSON.stringify(request);
  const focusInput = () => {
    if (!md()) return;

    queueMicrotask(() => {
      const input = view() === "conversation" ? composerRef() : inputRef();

      // On open, a kept query is selected to replace or edit; text being typed isn't.
      if (!input || document.activeElement === input) return;

      input.focus();
      if (input instanceof HTMLInputElement) input.select();
    });
  };
  const searchResponse = createAsync(
    async (): Promise<SearchResponse> => {
      const request = debouncedSearchRequest();

      if (!request.workspaceID) return EMPTY_SEARCH_RESPONSE;
      if (isNarrowerRequest(request, emptyRequest())) return { request, results: [] };

      const requestID = latestRequestID() + 1;

      setLatestRequestID(requestID);
      setRequestPending(true);

      try {
        const response = await currentSearchQuery(request);

        if (!response.results.length) setEmptyRequest(request);

        return { request, results: response.results };
      } catch (error) {
        console.error(error);

        return { request, results: [], error: true };
      } finally {
        if (requestID === latestRequestID()) {
          setRequestPending(false);
        }
      }
    },
    { initialValue: EMPTY_SEARCH_RESPONSE }
  );
  const response = createMemo((): SearchResponse => {
    const latestResponse = searchResponse.latest;
    const { request: latestRequest } = latestResponse;
    const { filters, query, workspaceID } = searchRequest();
    const isCurrent = getRequestKey(latestRequest) === getRequestKey(searchRequest());
    // Shown until the new ones arrive, so the list doesn't flash.
    const canKeepResults =
      Boolean(query && latestRequest?.query) &&
      !filters.length &&
      latestRequest?.workspaceID === workspaceID;

    if (!isShown("entries")) return EMPTY_SEARCH_RESPONSE;
    if (isCurrent) return latestResponse;
    if (!canKeepResults) return EMPTY_SEARCH_RESPONSE;

    return { results: latestResponse.results };
  });
  const titleMatches = useTitleMatches(() => (activeFilters().length ? "" : searchRequest().query));
  const results = createMemo(() => mergeResults(titleMatches(), response().results));
  const searching = () => {
    const currentRequest = searchRequest();

    if (!isShown("entries")) return false;

    return Boolean(
      getRequestKey(currentRequest) !== getRequestKey(debouncedSearchRequest()) || requestPending()
    );
  };
  const isWaiting = createMemo(() => view() === "search" && searching());
  // One object, so its row stays as the label changes.
  const askItem: PaletteOption = {
    id: ASK_ITEM_ID,
    get label() {
      return `Ask ${ASSISTANT_PROFILE.name} “${normalizedQuery()}”`;
    },
    sublabel: "Start a conversation",
    icon: "i-andesine:ande",
    group: ASSISTANT_PROFILE.name
  };
  const itemsAfterResults = createMemo((): PaletteOption[] => {
    return canAsk() ? [...conversationItems(), askItem] : conversationItems();
  });
  const resultsEndIndex = () => commands().length + results().length;
  const itemCount = () => {
    if (view() === "command") return optionItems().length;

    return resultsEndIndex() + itemsAfterResults().length;
  };
  const isEmpty = () => {
    if (view() === "command") return !optionItems().length;
    if (view() === "conversation") {
      return !conversation.messages().length && !conversation.pending();
    }

    const hasResults = searching() || response().error || results().length > 0;
    const hasNotice = isShown("entries") && !normalizedQuery();
    const hasItems = commands().length > 0 || conversationItems().length > 0;

    return !hasItems && !hasResults && !canAsk() && !hasNotice;
  };
  const inputValue = () => (view() === "command" ? commandInput() : query());
  const setInputValue = (value: string) => {
    if (view() === "command") {
      setCommandInput(value);
      setSelectedIndex(0);

      return;
    }

    const prefixScope = SCOPE_PREFIXES[value.charAt(0)];
    const isUnavailable = prefixScope === "assistant" && !palette.available();

    if (!prefixScope || isUnavailable) {
      setQuery(value);

      return;
    }

    const text = value.slice(1).trimStart();

    setScope(prefixScope);
    setQuery(text);
    // The same query doesn't update the input, which still has the prefix.
    inputRef()!.value = text;
  };
  const clearQuery = () => {
    setQuery("");
    setScope(undefined);
  };
  const exitMode = () => {
    setScope(undefined);
    focusInput();
  };
  const placeholder = () => {
    const mode = scope() && MODES[scope()!];

    return (
      command()?.input?.placeholder ??
      mode?.placeholder ??
      "Search, ask a question or run a command"
    );
  };
  const showSearch = () => {
    setCommand(undefined);
    palette.setConversing(false);
    setSelectedIndex(0);
    focusInput();
  };
  const startConversation = () => {
    palette.startConversation();
    focusInput();
  };
  const openResult = (result: EntryResult) => {
    const state: SearchNavigationState = {
      searchTarget: {
        entryID: result.entryID,
        headingPath: result.headingPath,
        query: normalizedQuery(),
        snippet: result.snippet
      }
    };

    captureEvent("search_used", { source: "session", trigger: "result_opened" });
    navigate(withWorkspacePanelParams(`/${workspaceID()}/${result.entryID}`, searchParams), {
      state
    });
    palette.close();
  };
  const runCommand = (selected: Command, input = "") => {
    if (!palette.opened()) return;

    captureEvent("command_used", { command: selected.id, source: "palette" });
    setCommandRun(true);
    palette.close();
    // Commands report their own errors.
    Promise.resolve(selected.run(input)).catch(() => undefined);
  };
  const selectCommand = (selected: Command) => {
    if (!selected.input) {
      runCommand(selected);

      return;
    }

    setCommand(selected);
    setCommandInput(selected.input.value ?? "");
    setSelectedIndex(0);
    focusInput();
  };
  const submitCommandInput = (index: number) => {
    const current = command();
    const input = current?.input?.options ? optionItems()[index]?.id : commandInput().trim();
    const isReady = Boolean(input) || current?.input?.optional;

    if (current && isReady) runCommand(current, input);
  };
  const askAssistant = () => {
    const content = normalizedQuery();

    palette.startConversation({ content });
    clearQuery();
    setFollowAnswer(true);
    sendRequest(content);
    focusInput();
  };
  const selectItem = (index: number) => {
    const selectedCommand = commands()[index];
    const result = results()[index - commands().length];
    const item = itemsAfterResults()[index - resultsEndIndex()];

    if (selectedCommand) {
      selectCommand(selectedCommand);
    } else if (result) {
      openResult(result);
    } else if (item?.id === ASK_ITEM_ID) {
      askAssistant();
    } else if (item) {
      // Only after it loads, so the list doesn't change before it.
      void palette.openConversation(item.id).then(() => {
        if (view() === "conversation") clearQuery();
      });
      focusInput();
    }
  };
  const selectResult = (index: number) => {
    setSelectedIndex(index);
    queueMicrotask(() => {
      resultsRef()
        .querySelector(`[data-search-result="${index}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
  };
  const scrollAnswerToEnd = () => {
    queueMicrotask(() => {
      const container = resultsRef();

      if (!container || !palette.opened() || !followAnswer()) return;

      container.scrollTop = container.scrollHeight;
    });
  };
  // After the closing animation, so the content doesn't change during it.
  const resetContent = () => {
    setEmptyRequest(undefined);

    if (commandRun() || !normalizedQuery()) clearQuery();

    setCommandRun(false);
    setCommand(undefined);
  };
  const handleInputKeyDown = (event: KeyboardEvent) => {
    const isSearch = view() === "search";
    const lastIndex = Math.max(itemCount() - 1, 0);
    const isAtStart = inputRef()?.selectionStart === 0 && inputRef()?.selectionEnd === 0;
    const isBack = event.key === "Backspace" && !inputValue();
    const isModeExit = isSearch && scope() && isAtStart && event.key === "Backspace";

    if (event.key !== "Escape") event.stopPropagation();
    if (event.isComposing) return;

    if (!isSearch && isBack) {
      event.preventDefault();
      showSearch();

      return;
    }

    if (isModeExit) {
      event.preventDefault();
      exitMode();

      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      selectResult(selectedIndex() >= lastIndex ? 0 : selectedIndex() + 1);

      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      selectResult(selectedIndex() <= 0 ? lastIndex : selectedIndex() - 1);

      return;
    }

    if (event.key !== "Enter") return;

    event.preventDefault();

    if (!isSearch) {
      submitCommandInput(selectedIndex());

      return;
    }

    if (!md()) {
      inputRef()?.blur();

      return;
    }

    const titleMatchesEndIndex = commands().length + titleMatches().length;
    const isFoundResult =
      selectedIndex() >= titleMatchesEndIndex && selectedIndex() < resultsEndIndex();

    // Results can still be of the previous query.
    if (isFoundResult && searching()) return;

    selectItem(selectedIndex());
  };

  createEffect(() => {
    const unregister = registerShortcuts(
      {
        "$mod+k": () => {
          palette.open();

          return true;
        }
      },
      { ignore: () => false }
    );

    onCleanup(unregister);
  });
  createEffect(
    on([palette.opened, palette.conversing], ([opened]) => {
      if (opened) focusInput();
    })
  );
  onCleanup(
    subscribeToUpdates((event) => {
      if (event.action === "assistant-message:update") {
        // Once for each item, so a collection that the member closes stays closed.
        const newIDs = getCreatedItems(event.data)
          .map(({ id }) => id)
          .filter((id) => !shownItemIDs.has(id));

        newIDs.forEach((id) => shownItemIDs.add(id));
        if (newIDs.length) setCreatedItemIDs((ids) => [...ids, ...newIDs]);
      }

      if (event.action !== "assistant-command:run") return;

      const { callID, clientID, command: id, input } = event.data;

      if (clientID !== palette.clientID) return;

      runAssistantCommand(getCommands(), id, input)
        .then((result) => client.assistant.conversations.completeCommand({ callID, result }))
        .catch((error) => {
          console.error("Failed to answer the assistant's command", error);
        });
    })
  );
  createEffect(() => {
    query();
    scope();
    activeFilters();
    setSelectedIndex(0);
  });
  // Rows move when results arrive; the selection moves with them.
  createEffect(
    on(
      () => results().length,
      (count, previousCount = 0) => {
        const isAfterResults = selectedIndex() >= commands().length + previousCount;

        if (selectedIndex() > 0 && isAfterResults) {
          setSelectedIndex(selectedIndex() + count - previousCount);
        }
      },
      { defer: true }
    )
  );
  createEffect(() => {
    searchRequest();

    if (!isWaiting()) {
      setSearchSlow(false);

      return;
    }

    const timeout = setTimeout(() => setSearchSlow(true), SKELETON_DELAY);

    onCleanup(() => clearTimeout(timeout));
  });
  createEffect(() => {
    conversation.messages();
    conversation.queued();
    if (palette.conversing()) scrollAnswerToEnd();
  });
  createEffect(() => {
    response();
    conversation.messages();
    view();

    queueMicrotask(() => scrollShadowController.processScrollState());
  });

  const content = () => {
    const [contentHeight, setContentHeight] = createSignal<number>();
    const [resizing, setResizing] = createSignal(false);
    const resultsHeight = () => {
      const height = contentHeight();

      return height && height + RESULTS_BOTTOM_PADDING;
    };
    const maxResultsHeight = () => {
      return MAX_RESULTS_HEIGHT[view() === "conversation" ? "conversation" : "search"];
    };
    // Content that fits after the transition doesn't need to scroll.
    const isScrollHidden = () => {
      const [pixels, part] = maxResultsHeight();
      const maxHeight = Math.min((window.innerHeight * part) / 100, pixels);

      return md() && resizing() && (resultsHeight() ?? 0) <= maxHeight;
    };

    let contentRef: HTMLDivElement | undefined;

    createEffect(
      on(
        resultsHeight,
        () => {
          const timeout = setTimeout(() => setResizing(false), RESIZE_DURATION);

          setResizing(true);
          onCleanup(() => clearTimeout(timeout));
        },
        { defer: true }
      )
    );
    onMount(() => {
      const observer = new ResizeObserver(([entry]) => {
        setContentHeight(Math.ceil(entry.contentRect.height));
        if (view() === "conversation" && conversation.running()) scrollAnswerToEnd();
      });

      observer.observe(contentRef!);
      onCleanup(() => observer.disconnect());
    });
    onCleanup(resetContent);

    return (
      <div
        class="flex min-h-0 w-full flex-1 flex-col gap-2"
        onKeyDown={(event) => {
          if (event.key === "Escape" && view() !== "search") showSearch();
        }}
      >
        <div class="flex shrink-0 items-center gap-1 px-1 pt-1">
          <Show when={view() !== "search"}>
            <Tooltip content="Back to search" fixed>
              <IconButton
                icon="i-lucide:arrow-left"
                variant="ghost"
                aria-label="Back to search"
                onClick={showSearch}
              />
            </Tooltip>
          </Show>
          <Show when={view() === "search" && scope()}>
            {(current) => (
              <Tooltip content={MODES[current()].label}>
                <div class="relative flex items-center justify-center">
                  <div class="absolute left-0 top-0 h-full w-full rounded-lg bg-gradient-to-tr opacity-10 dark:opacity-20" />
                  <IconButton
                    variant="link"
                    hover={false}
                    icon={MODES[current()].icon}
                    aria-label="Show everything"
                    onClick={exitMode}
                  />
                </div>
              </Tooltip>
            )}
          </Show>
          <Show
            when={view() !== "conversation"}
            fallback={
              <>
                <ConversationTitle />
                <Show when={conversation.messages().length > 0}>
                  <Tooltip content="Delete conversation" fixed>
                    <IconButton
                      icon="i-lucide:trash-2"
                      variant="ghost"
                      aria-label="Delete conversation"
                      onClick={() => setDeleting(true)}
                    />
                  </Tooltip>
                </Show>
                <Tooltip content="New conversation" fixed>
                  <IconButton
                    icon="i-lucide:message-square-plus"
                    variant="ghost"
                    aria-label="New conversation"
                    onClick={startConversation}
                  />
                </Tooltip>
              </>
            }
          >
            <Input
              color="base"
              variant="solid"
              ref={(input) => {
                setInputRef(input);
                if (palette.opened()) focusInput();
              }}
              value={inputValue()}
              setValue={setInputValue}
              placeholder={placeholder()}
              aria-label={view() === "search" && !scope() ? "Search query" : placeholder()}
              maxLength={command()?.input?.maxLength ?? 500}
              onKeyDown={handleInputKeyDown}
              role="combobox"
              class={clsx(
                "bg-transparent focus:shadow-none",
                (view() === "command" || scope()) && "pl-1"
              )}
              aria-autocomplete="list"
              aria-controls="workspace-search-results"
              aria-expanded={palette.opened()}
              aria-activedescendant={
                selectedIndex() < itemCount()
                  ? `workspace-search-result-${selectedIndex()}`
                  : undefined
              }
            />
          </Show>
          <Show when={view() === "search" && isShown("entries")}>
            <AddSearchFilter filters={filterDrafts()} setFilters={setFilterDrafts} />
          </Show>
        </div>
        <Show when={view() === "search" && isShown("entries")}>
          <SearchFilters filters={filterDrafts()} setFilters={setFilterDrafts} />
        </Show>
        <div
          class={clsx(
            "relative flex min-h-0 flex-1 overflow-hidden md:flex-initial",
            // Answers grow in small steps, which the transition would follow too late.
            !(view() === "conversation" && conversation.running()) &&
              "transition-[height,margin] duration-150 ease-out motion-reduce:transition-none",
            isEmpty() && (view() === "conversation" ? "md:-mt-2" : "md:-mt-1")
          )}
          style={{
            height:
              md() && resultsHeight() !== undefined
                ? `min(${resultsHeight()}px, ${maxResultsHeight()[1]}dvh, ${maxResultsHeight()[0]}px)`
                : undefined
          }}
        >
          <div class={isScrollHidden() ? "hidden" : "contents"}>
            <ScrollShadow
              controller={scrollShadowController}
              scrollableContainerRef={resultsRef}
              color={md() ? "base" : "white"}
            />
          </div>
          <div
            id="workspace-search-results"
            ref={setResultsRef}
            role={view() === "conversation" ? "region" : "listbox"}
            aria-label={view() === "conversation" ? "Conversation" : undefined}
            aria-busy={conversation.running() || searching()}
            onScroll={(event) => {
              const container = event.currentTarget;
              const remaining =
                container.scrollHeight - container.scrollTop - container.clientHeight;
              const scrolledUp = container.scrollTop < lastScrollTop();

              setFollowAnswer(remaining < (scrolledUp ? 1 : 48));
              setLastScrollTop(container.scrollTop);
            }}
            class={clsx(
              "relative z-0 flex min-h-0 w-full flex-1 flex-col scrollbar-sheet px-1 pb-1",
              isScrollHidden() ? "overflow-y-hidden" : "overflow-y-auto"
            )}
          >
            <div ref={contentRef} class="flex shrink-0 flex-col gap-px">
              <Show when={view() === "search"}>
                <PaletteItems
                  items={commands()}
                  firstIndex={0}
                  selectedIndex={selectedIndex()}
                  setSelectedIndex={setSelectedIndex}
                  onSelect={selectItem}
                />
                <Show when={(isWaiting() && searchSlow()) || results().length}>
                  <PaletteLabel>
                    {normalizedQuery() || filterDrafts().length ? "Entries" : "Recently updated"}
                  </PaletteLabel>
                </Show>
              </Show>
              <Switch>
                <Match when={view() === "command"}>
                  <PaletteItems
                    items={optionItems()}
                    firstIndex={0}
                    selectedIndex={selectedIndex()}
                    setSelectedIndex={setSelectedIndex}
                    onSelect={submitCommandInput}
                  />
                </Match>
                <Match when={view() === "conversation"}>
                  <Conversation
                    menuMount={menuMount()}
                    startNew={startConversation}
                    delete={() => setDeleting(true)}
                  />
                </Match>
                <Match when={isWaiting() && !results().length}>
                  <Show when={searchSlow()}>
                    <SearchResultsSkeleton />
                  </Show>
                </Match>
                <Match when={response().error && !results().length}>
                  <SearchResultNotice
                    color="danger"
                    icon="i-lucide:triangle-alert"
                    label="Search is unavailable"
                    sublabel="Check your connection and try again"
                  />
                </Match>
                <Match when={isShown("entries") && (results().length || !normalizedQuery())}>
                  <SearchResults
                    query={normalizedQuery()}
                    results={results()}
                    firstIndex={commands().length}
                    selectedIndex={selectedIndex()}
                    setSelectedIndex={setSelectedIndex}
                    openResult={openResult}
                  />
                </Match>
              </Switch>
              <Show when={view() === "search"}>
                <PaletteItems
                  items={itemsAfterResults()}
                  firstIndex={resultsEndIndex()}
                  selectedIndex={selectedIndex()}
                  setSelectedIndex={setSelectedIndex}
                  onSelect={selectItem}
                />
              </Show>
            </div>
          </div>
        </div>
        <Show when={view() === "conversation"}>
          <div
            class="flex shrink-0"
            onKeyDown={(event) => {
              if (event.key !== "Escape") event.stopPropagation();
            }}
          >
            <Composer
              ref={(input) => {
                setComposerRef(input);
                if (palette.opened()) focusInput();
              }}
              onSend={() => setFollowAnswer(true)}
            />
          </div>
        </Show>
        {/* The menus' portal, in the dialog for its focus trap. */}
        <div ref={setMenuMount} class="absolute" />
      </div>
    );
  };

  return (
    <>
      <Show
        when={md()}
        fallback={
          <Dropdown
            title="Search"
            class="md:hidden"
            anchorPoint={{ x: 0, y: 0 }}
            mobileSheetDragFromContent={false}
            opened={palette.opened()}
            setOpened={(opened) => {
              if (!opened) palette.close();
            }}
            cardProps={{ style: { "min-height": "60dvh" } }}
            portal
          >
            {content()}
          </Dropdown>
        }
      >
        <Dialog
          opened={palette.opened()}
          closeOnEscape={view() === "search"}
          onOverlayClick={palette.close}
          backdrop={false}
          size="xlarge"
          cardClass={clsx(
            "max-h-[80dvh] rounded-2xl p-1 gap-2 transition-[width] duration-150 ease-out motion-reduce:transition-none",
            // The editor's 44rem content, with the space around it.
            view() === "conversation" && "w-[45.5rem]"
          )}
          wrapperClass="absolute top-[10dvh]"
          aria-label="Search workspace"
        >
          {content()}
        </Dialog>
      </Show>
      {/* Outside the palette, so its Escape doesn't reach it. */}
      <DeleteConversationDialog opened={deleting()} close={() => setDeleting(false)} />
    </>
  );
};

export { SearchDialog };
