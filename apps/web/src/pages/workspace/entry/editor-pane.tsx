import { createRef, Tip } from "@andesine/components";
import type {
  EditorAssistant,
  EditorCommentInput,
  EditorComments,
  EditorCommentsPanel,
  EditorCommentThread,
  EditorInstance,
  EditorLinkedThread,
  EditorSchemaField,
  EditorSuggesting
} from "@andesine/editor";
import {
  applySuggestion,
  getStaleStatus,
  isRejectedSave,
  isSharedBlock,
  rebaseSuggestion,
  updateComments
} from "@andesine/editor";
import {
  createAsync,
  query,
  revalidate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams
} from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component, createEffect, createMemo, createSignal, on, onCleanup } from "solid-js";
import { useLayout } from "#web/context/layout";
import { useAssistant } from "#web/context/assistant";
import { usePalette } from "#web/context/palette";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { useTextSuggestionsSetting } from "#web/lib/data/text-suggestions";
import { client } from "#web/lib/api";
import { type CommentThread, commentThreadsQuery } from "#web/lib/data/comments";
import {
  entryPeopleQuery,
  mutedThreadsQuery,
  notificationsQuery,
  useMarkReadMutation,
  useMuteThreadMutation
} from "#web/lib/data/notifications";
import { ASSISTANT_PROFILE, membershipsQuery } from "#web/lib/data/people";
import { getStartText } from "#web/lib/onboarding";
import { formatRelativeTime } from "#web/lib/primitives";
import {
  getSearchNavigationTarget,
  getSectionTarget,
  scrollToSearchTarget,
  type SearchNavigationTarget
} from "#web/lib/search-navigation";
import { schemaDraftQuery } from "#web/lib/data/schema-versions";
import { COMMENTS_PANEL_ID, useComments } from "../comments/context";
import { DeleteThreadDialog } from "../comments/delete-thread-dialog";
import {
  getOwnSuggestions,
  keepPrivateComments,
  mapThread,
  toSuggestionInput
} from "../comments/mapping";
import { CollaborativeEditorPane } from "../editor/collaborative-editor-pane";
import type { DocumentLoadState } from "../editor/document-load-state";
import { createGhostText } from "../editor/ghost-text";
import { landingDraftsOpened } from "../landing-drafts-dialog";
import { AssistantPrompt } from "./assistant-prompt";
import { createEditorPeople } from "../editor/people";
import { RIGHT_SIDE_PANEL_PARAM } from "../panel-navigation";
import { DEFAULT_RIGHT_SIDE_PANEL_WIDTH } from "../right-side-panel";
import { useSchemaActions } from "../side-panel/explorer/schema-actions";

interface MappedThread {
  /** The loaded thread as JSON, to tell when it changes. */
  source: string;
  context: object;
  thread: EditorCommentThread;
}
interface StartLine {
  element: HTMLElement;
  end: number;
}

type EditorDocument = EditorInstance["state"]["doc"];
type Member = Awaited<ReturnType<typeof membershipsQuery>>[number];

const LIVE_STATUS_DELAY = 300;
const LIVE_STATUS_MAX_DELAY = 2000;
// Failures in a row before a retried save shows its error.
const SILENT_SAVE_FAILURES = 3;

const EditorPane: Component = () => {
  const { canAskAssistant, currentWorkspace, currentSession, content, subscribeToUpdates } =
    useWorkspace();
  const notify = useNotify();
  const textSuggestionsSetting = useTextSuggestionsSetting();
  const { layout, setLayout } = useLayout();
  const commentsPanel = useComments();
  const assistant = useAssistant();
  const { confirmProposal } = useSchemaActions();
  const palette = usePalette();
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [editorInstance, setEditorInstance] = createSignal<EditorInstance | null>(null);
  // The live content, for statuses before the threads reload.
  const [liveDocument, setLiveDocument] = createSignal<EditorDocument | null>(null);
  const [documentLoadState, setDocumentLoadState] = createSignal<DocumentLoadState | null>(null);
  const [handledSearchTarget, setHandledSearchTarget] = createRef<SearchNavigationTarget | null>(
    null
  );
  const [openedEntryID, setOpenedEntryID] = createRef<string | null>(null);
  const [schemaFields, setSchemaFields] = createSignal<EditorSchemaField[]>();
  const [commentThreads, setCommentThreads] = createSignal<CommentThread[]>([]);
  const [linkedThread, setLinkedThread] = createSignal<EditorLinkedThread | null>(null);
  const [members, setMembers] = createSignal(new Map<string, Member>());
  const [threadDeletion, setThreadDeletion] = createSignal<CommentThread | null>(null);
  const [deletingThread, setDeletingThread] = createSignal(false);
  const [answeringThreadIDs, setAnsweringThreadIDs] = createSignal<string[]>([]);
  const createCommentAction = <T, R extends CommentThread | void>(
    action: (input: T) => Promise<R>,
    error: string,
    // Suggestion saves retry instead, as a reload could drop threads they create meanwhile.
    isRetried = false
  ) => {
    const mutation = createMutation(() => ({
      mutationFn: action,
      onSuccess: (thread) => {
        if (isRetried) failedSaves = 0;

        // A deletion returns no thread.
        if (thread) {
          putCommentThread(thread);
        } else {
          void revalidateCommentThreads();
        }
      },
      // Others reload stale threads; retried saves notify only when rejected or failing repeatedly.
      onError: (failure) => {
        const isExpired = (failure as { status?: unknown } | null)?.status === 401;

        if (isRetried) failedSaves += 1;

        const isShown =
          !isRetried ||
          isRejectedSave(failure) ||
          failedSaves === (isExpired ? 1 : SILENT_SAVE_FAILURES);

        if (isShown) notify({ type: "error", text: error });

        if (!isRetried) void revalidateCommentThreads();
      }
    }));

    return (input: T) => mutation.mutateAsync(input);
  };
  const createThread = createCommentAction(
    (input: EditorCommentInput & { entryID: string }) => client.comments.createThread(input),
    "Failed to add the comment"
  );
  const reply = createCommentAction(
    (input: { threadID: string; content: string }) => client.comments.reply(input),
    "Failed to reply"
  );
  const updateComment = createCommentAction(
    (input: { id: string; content: string }) => client.comments.update(input),
    "Failed to update the comment"
  );
  const deleteComment = createCommentAction(
    (id: string) => client.comments.delete({ id }),
    "Failed to delete the comment"
  );
  const shareComment = createCommentAction(
    (id: string) => client.comments.share({ id }),
    "Failed to share the comment"
  );
  const applyProposal = createCommentAction(
    (id: string) => client.comments.applyProposal({ id }),
    "Failed to apply the changes"
  );
  const dismissProposal = createCommentAction(
    (id: string) => client.comments.dismissProposal({ id }),
    "Failed to dismiss the changes"
  );
  const resolveThread = createCommentAction(
    (id: string) => client.comments.resolve({ id, resolved: true }),
    "Failed to resolve the thread"
  );
  const reopenThread = createCommentAction(
    (id: string) => client.comments.resolve({ id, resolved: false }),
    "Failed to reopen the thread"
  );
  // In the editor, so undo reverts it.
  const applyInEditor = createCommentAction(async (id: string) => {
    const editor = editorInstance();

    if (editor) await applySuggestion(editor, id);
  }, "Failed to apply the suggestion");
  const suggestChange = createCommentAction(
    (input: Parameters<typeof client.comments.suggest>[0]) => client.comments.suggest(input),
    "Failed to save the suggestion",
    true
  );
  const updateSuggestion = createCommentAction(
    (input: Parameters<typeof client.comments.updateSuggestion>[0]) => {
      return client.comments.updateSuggestion(input);
    },
    "Failed to save the suggestion",
    true
  );
  const selectedEntryID = () => params.slug;
  const availableEntryID = createMemo(() => {
    const entryID = selectedEntryID();

    if (!entryID) return null;

    return content.entriesCollection().findOne({ id: entryID })?.id ?? null;
  });
  const collectionID = createMemo(() => {
    return content.entries.get({ entryID: availableEntryID() || "" })?.collectionID || null;
  });
  const schemaDetails = createAsync(async () => {
    const currentCollectionID = collectionID();

    if (!currentCollectionID) return null;

    return {
      collectionID: currentCollectionID,
      ...(await schemaDraftQuery({ collectionID: currentCollectionID }))
    };
  });
  const revalidateCommentThreads = () => {
    const entryID = availableEntryID();

    return entryID ? revalidate(commentThreadsQuery.keyFor(entryID)) : undefined;
  };
  // The cache too, so it isn't stale on return.
  const changeCommentThreads = (
    entryID: string,
    change: (threads: CommentThread[]) => CommentThread[]
  ) => {
    if (entryID !== availableEntryID()) return;

    // A load in progress may miss the change.
    if (commentsPanel.loading()) {
      void revalidateCommentThreads();
      return;
    }

    const threads = change(commentThreads());

    setCommentThreads(threads);
    query.set(commentThreadsQuery.keyFor(entryID), threads);
  };
  const putCommentThread = (thread: CommentThread, complete = false) => {
    changeCommentThreads(thread.entryID, (threads) => {
      const isNew = !threads.some(({ id }) => id === thread.id);

      return isNew
        ? [...threads, thread]
        : threads.map((current) => {
            if (current.id !== thread.id) return current;

            return complete ? thread : keepPrivateComments(thread, current);
          });
    });
  };
  const loadedCommentThreads = createAsync(async () => {
    const entryID = availableEntryID();

    return { entryID, threads: entryID ? await commentThreadsQuery(entryID) : [] };
  });
  const loadedMembers = createAsync(() => membershipsQuery());
  const canResolve = () => {
    return !content.syncing() && content.canEntry(collectionID(), "comment:resolve");
  };
  const canComment = () => {
    return !content.syncing() && content.canEntry(collectionID(), "comment:create");
  };
  const canUpdate = () => content.canEntry(collectionID(), "entry:update");
  // With initial values, so these don't suspend the editor.
  const loadedPeople = createAsync(
    async () => {
      const entryID = availableEntryID();
      const canMention = canComment() || canUpdate();

      return entryID && canMention ? entryPeopleQuery(entryID) : [];
    },
    { initialValue: [] }
  );
  const mutedThreadIDs = createAsync(
    async (): Promise<string[]> => {
      const entryID = availableEntryID();

      return entryID ? mutedThreadsQuery(entryID) : [];
    },
    { initialValue: [] }
  );
  const inbox = createAsync(() => notificationsQuery(true), { initialValue: null });
  const people = createEditorPeople(() => loadedPeople.latest);
  const markReadMutation = useMarkReadMutation();
  const muteMutation = useMuteThreadMutation();
  const markThreadRead = (threadID: string) => {
    const hasUnread = inbox.latest?.data.some((notification) => {
      return notification.threadID === threadID && !notification.readAt;
    });

    // Also before the inbox loads, e.g. from an email link.
    if (hasUnread !== false && !content.offline()) markReadMutation.mutate({ threadID });
  };
  // Once their suggestions load; not syncing, which would rebuild the fork.
  const suggesting = () => {
    const canSuggest = content.canEntry(collectionID(), "comment:create");

    return canSuggest && !commentsPanel.loading() && (commentsPanel.suggesting() ?? !canUpdate());
  };
  const assistantID = createMemo(() => currentWorkspace()?.assistant.memberID);
  const getAuthorName = (authorID: string | null) => {
    if (authorID && authorID === assistantID()) return ASSISTANT_PROFILE.name;

    const profile = members().get(authorID ?? "")?.profile;

    return profile ? profile.name || profile.email : "Former member";
  };
  const ownMemberID = () => {
    const userID = currentSession()?.user.id;

    return [...members()].find(([, member]) => member.userID === userID)?.[0] ?? null;
  };
  const isOwnComment = (authorID: string | null) => Boolean(authorID) && authorID === ownMemberID();
  // Stable, so a new active thread doesn't recreate the comments.
  const editorCommentsPanel: EditorCommentsPanel = {
    get active() {
      return commentsPanel.active();
    },
    activate: (threadID) => {
      commentsPanel.activate(threadID, false);
      if (commentsPanel.mobile()) commentsPanel.setSheetOpened(true);
    },
    setOrder: commentsPanel.setOrder,
    setDraft: (draft) => {
      commentsPanel.setDraft(draft);
      if (draft && commentsPanel.mobile()) commentsPanel.setSheetOpened(true);
    }
  };
  // Keeps a changed status's thread, so unchanged statuses don't redraw the comments.
  const liveThreadCache = new WeakMap<EditorCommentThread, EditorCommentThread>();

  let failedSaves = 0;
  let mappedThreads = new Map<string, MappedThread>();

  const mapEditorThread = (thread: CommentThread) => {
    return mapThread(thread, {
      getMemberName: getAuthorName,
      getMemberImage: (authorID) => people.get(authorID ?? "")?.image,
      isOwn: ({ authorID }) => isOwnComment(authorID),
      canResolve: canResolve(),
      assistantID: canAskAssistant() ? assistantID() : undefined
    });
  };
  // Unchanged threads keep their object, so they don't redraw.
  const mappingContext = createMemo(() => ({
    members: members(),
    assistantID: assistantID(),
    canAskAssistant: canAskAssistant(),
    ownMemberID: ownMemberID(),
    canResolve: canResolve()
  }));
  const editorThreads = createMemo(() => {
    const context = mappingContext();
    const next = new Map<string, MappedThread>();
    const threads = commentThreads().map((thread) => {
      const source = JSON.stringify(thread);
      const cached = mappedThreads.get(thread.id);
      const isUnchanged = cached?.source === source && cached.context === context;
      const mapped = isUnchanged ? cached.thread : mapEditorThread(thread);

      next.set(thread.id, { source, context, thread: mapped });

      return mapped;
    });

    mappedThreads = next;

    return threads;
  });
  const liveThreads = createMemo(
    () => {
      const document = liveDocument();

      if (!document || suggesting()) return editorThreads();

      return editorThreads().map((thread) => {
        const { suggestion, resolved, autoResolved } = thread;
        const isSettled = !suggestion || suggestion.applied || (resolved && !autoResolved);

        if (isSettled) return thread;

        // Rebased on the live content; unappliable ones resolve, as on the server.
        const rebased = rebaseSuggestion(document, suggestion);
        const state = rebased
          ? { status: "active" as const, suggestion: rebased, resolved: false }
          : { status: getStaleStatus(document, suggestion), suggestion, resolved: true };
        const cached = liveThreadCache.get(thread);
        const isState = (current?: EditorCommentThread) => {
          const { status, suggestion, resolved } = current ?? {};

          return JSON.stringify({ status, suggestion, resolved }) === JSON.stringify(state);
        };
        const live = isState(thread) ? thread : isState(cached) ? cached! : { ...thread, ...state };

        liveThreadCache.set(thread, live);

        return live;
      });
    },
    undefined,
    { equals: (a, b) => a.length === b.length && a.every((thread, index) => thread === b[index]) }
  );
  const comments = createMemo((): EditorComments => ({
    threads: liveThreads(),
    people,
    authorName: getAuthorName(ownMemberID()),
    authorImage: members().get(ownMemberID() ?? "")?.profile.image ?? undefined,
    canComment: canComment(),
    canResolve: canResolve(),
    // Suggesting mode shows the fork, which applying would change.
    canApply: canResolve() && canUpdate() && !suggesting(),
    showSuggestions: commentsPanel.suggestionsShown(),
    create: async (input) => {
      const entryID = availableEntryID();

      if (entryID) await createThread({ ...input, entryID });
    },
    reply: (threadID, content) => reply({ threadID, content }),
    update: (id, content) => updateComment({ id, content }),
    remove: async (id) => {
      const thread = commentThreads().find(({ comments }) => comments[0]?.id === id);

      if (thread) setThreadDeletion(thread);
      else await deleteComment(id);
    },
    share: shareComment,
    applyProposal: async ({ id, proposal }) => {
      if (proposal && (await confirmProposal(proposal))) await applyProposal(id);
    },
    dismissProposal,
    isAnswering: (threadID) => answeringThreadIDs().includes(threadID),
    resolve: resolveThread,
    reopen: reopenThread,
    apply: applyInEditor,
    setApplied: (id, applied) => client.comments.setApplied({ id, applied }),
    isMuted: (threadID) => mutedThreadIDs.latest.includes(threadID),
    mute: (threadID, muted) => {
      const entryID = availableEntryID();

      if (entryID) muteMutation.mutate({ entryID, threadID, muted });
    },
    // The panel replaces the cards while open, and always on mobile.
    panel: commentsPanel.panelOpened() || commentsPanel.mobile() ? editorCommentsPanel : undefined,
    linkedThread: linkedThread(),
    formatTime: formatRelativeTime
  }));
  const ownSuggestions = createMemo(() => {
    const memberID = ownMemberID();

    return getOwnSuggestions(commentThreads(), ({ authorID }) => authorID === memberID);
  });
  const editorSuggesting = createMemo((): EditorSuggesting | undefined => {
    // Fixed, so late saves don't reach another entry.
    const entryID = availableEntryID();

    if (!entryID || !suggesting()) return undefined;

    return {
      own: ownSuggestions(),
      create: async (patch) => (await suggestChange({ ...toSuggestionInput(patch), entryID })).id,
      update: (id, patch) => updateSuggestion({ id, ...toSuggestionInput(patch) }),
      remove: async (threadID) => {
        const firstID = commentThreads().find(({ id }) => id === threadID)?.comments[0]?.id;

        // The first comment's deletion deletes the thread; one not listed yet fails, to retry.
        if (!firstID) throw new Error("The suggestion isn't loaded yet");

        // Without reloading the list, which could drop threads its save creates meanwhile.
        await client.comments.delete({ id: firstID });
        changeCommentThreads(entryID, (threads) => threads.filter(({ id }) => id !== threadID));
      }
    };
  });
  const editorAssistant = createMemo((): EditorAssistant | undefined => {
    if (!palette.available()) return undefined;

    return {
      name: ASSISTANT_PROFILE.name,
      get opened() {
        return Boolean(palette.target());
      },
      open: palette.openPrompt,
      close: palette.closePrompt,
      prompt: AssistantPrompt
    };
  });
  const ghostText = createMemo(() => {
    const entryID = availableEntryID();

    if (!palette.available() || palette.target() || !entryID || !canUpdate()) return undefined;

    return createGhostText(entryID, notify, textSuggestionsSetting, assistant);
  });
  const editorPrompt = () => {
    const isAsking = Boolean(palette.target());

    return availableEntryID() && canUpdate() && !isAsking ? assistant.editorPrompt() : undefined;
  };
  const contentReady = createMemo(() => {
    const loadState = documentLoadState();

    return Boolean(
      loadState?.editorReady && (loadState.initialSyncComplete || loadState.hasLocalSnapshot)
    );
  });
  const deleteThread = async () => {
    const thread = threadDeletion();

    if (!thread) return;

    setDeletingThread(true);

    try {
      await deleteComment(thread.comments[0]!.id);
      setThreadDeletion(null);
    } catch {
      // Reported by the action.
    } finally {
      setDeletingThread(false);
    }
  };
  const commentFirstBlock = () => {
    const editor = editorInstance();
    const block = editor?.state.doc.content.content.find(({ type, attrs }) => {
      return type.name !== "title" && typeof attrs.id === "string";
    });
    const blockID = block?.attrs.id as string | undefined;

    if (!editor || !blockID || !isSharedBlock(editor, blockID)) return;

    updateComments(editor, { draft: { target: { blockID }, draft: { blockID } } });
  };
  const editable = createMemo(() => {
    const canEdit = canUpdate() || suggesting();

    return !content.syncing() && !content.hasActiveSchemaMigration(collectionID()) && canEdit;
  });
  const getStartLine = (): StartLine | undefined => {
    const editor = editorInstance();

    let position: number | undefined;

    editor?.state.doc.forEach(({ type }, offset) => {
      if (type.name === "paragraph") position ??= offset;
    });

    if (!editor || editor.isDestroyed || position === undefined) return undefined;

    const element = editor.view.nodeDOM(position);
    const end = position + editor.state.doc.nodeAt(position)!.nodeSize;

    return element instanceof HTMLElement ? { element, end } : undefined;
  };
  const showStartTip = () => {
    const startID = currentWorkspace()?.exampleCollectionID;
    const isStartEntry = Boolean(startID) && collectionID() === startID;
    const isReady = contentReady() && editable() && Boolean(getStartLine());
    const isBusy = assistant.editorFocused() || landingDraftsOpened();

    return isStartEntry && isReady && !isBusy && assistant.tipStep() === "write_line";
  };
  const addFirstLine = () => {
    const editor = editorInstance();
    const startLine = getStartLine();

    if (!editor || !startLine) return;

    const { end } = startLine;
    const next = editor.state.doc.nodeAt(end);
    const isLineReady = next?.type.name === "paragraph" && next.content.size === 0;
    const chain = editor.chain();

    if (!isLineReady) chain.insertContentAt(end, { type: "paragraph" });

    chain.focus(end + 1).run();
  };
  const startTipActions = [
    {
      label: "Write the first line",
      icon: "i-lucide:pencil-line",
      onClick: () => {
        assistant.closeTip("write_line");
        addFirstLine();
      }
    },
    { label: "Not now", icon: "i-lucide:x", onClick: () => assistant.skipStep("write_line") }
  ];
  const workspaceID = () => params.workspaceID || currentWorkspace()?.id || "unknown";
  // Actions depend on permissions, which load after the content.
  const loading = () => content.loading() || content.accessLoading();
  const emptyWorkspace = () => {
    return !loading() && !content.offline() && content.entries.getVisible().length === 0;
  };
  // A memo, so other navigation in the entry doesn't scroll to the section again.
  const sectionTarget = createMemo(() => {
    return getSectionTarget(selectedEntryID() ?? "", location.hash);
  });

  createEffect(() => commentsPanel.setComments(comments()));
  commentsPanel.setStartComment(() => commentFirstBlock);
  createEffect(
    on(availableEntryID, () => {
      commentsPanel.activate(null, false);
      commentsPanel.setOrder([]);
      setCommentThreads([]);
      commentsPanel.setLoading(true);
      commentsPanel.setSuggesting(undefined);
      setLinkedThread(null);
    })
  );
  onCleanup(() => {
    commentsPanel.setComments(null);
    commentsPanel.setStartComment(null);
  });
  createEffect(on(commentsPanel.active, (threadID) => threadID && markThreadRead(threadID)));
  // Links from notifications open their thread in the shown panel, else in the editor's cards.
  createEffect(() => {
    const threadID = searchParams.thread;
    // Until navigation ends, the threads can be the previous entry's.
    const isLoaded =
      !commentsPanel.loading() &&
      loadedCommentThreads()?.entryID === params.slug &&
      Boolean(liveDocument());

    if (typeof threadID !== "string" || !isLoaded) return;

    // Live, as suggestions that no longer apply resolve before the server's copy does.
    const thread = liveThreads().find(({ id }) => id === threadID);
    const isPanelShown = commentsPanel.panelOpened() || commentsPanel.mobile();
    const isOnEntry = thread && !thread.blockID && !thread.quote && !thread.suggestion;
    // The editor shows only open threads with a place in the text.
    const isPanelOnly = thread?.resolved || thread?.status === "orphaned" || isOnEntry;

    if (isPanelOnly && !isPanelShown) {
      setSearchParams({ [RIGHT_SIDE_PANEL_PARAM]: COMMENTS_PANEL_ID }, { replace: true });

      if (layout.rightSidePanelWidth === 0) {
        setLayout("rightSidePanelWidth", DEFAULT_RIGHT_SIDE_PANEL_WIDTH);
      }

      return;
    }

    setSearchParams({ thread: undefined }, { replace: true });

    if (!thread) return;

    // In the panel, activating the thread marks it read.
    if (isPanelShown) {
      editorCommentsPanel.activate(threadID);
    } else {
      setLinkedThread({ threadID });
      markThreadRead(threadID);
    }
  });

  // In effects, so loading doesn't suspend the editor.
  createEffect(() => {
    const loaded = loadedCommentThreads();

    setCommentThreads(loaded?.threads ?? []);
    commentsPanel.setLoading(loaded === undefined);
  });
  createEffect(() => {
    setMembers(new Map((loadedMembers() ?? []).map((member) => [member.id, member])));
  });
  onCleanup(
    subscribeToUpdates((event) => {
      if (event.action === "comment-thread:update") {
        putCommentThread(event.data, Boolean(event.recipientID));
      }

      if (event.action === "assistant-run:update") {
        const { threadID, running } = event.data;

        setAnsweringThreadIDs((ids) => {
          const others = ids.filter((id) => id !== threadID);

          return running ? [...others, threadID] : others;
        });
      }

      if (event.action === "comment-thread:delete") {
        const { id, entryID } = event.data;

        changeCommentThreads(entryID, (threads) => threads.filter((thread) => thread.id !== id));
      }
    })
  );
  // Events are missed while offline.
  createEffect(
    on(
      content.offline,
      (offline) => {
        if (offline) setAnsweringThreadIDs([]);
        else void revalidateCommentThreads();
      },
      { defer: true }
    )
  );

  // Read in an effect, so that loading the schema doesn't suspend the editor.
  // Until another collection's schema loads, the previous one is still returned.
  createEffect(() => {
    const details = schemaDetails();
    const current = details?.collectionID === collectionID();

    setSchemaFields(current ? details?.result?.effective?.definition.fields : undefined);
  });
  createEffect(
    on(
      () => content.hasActiveSchemaMigration(collectionID()),
      (active, wasActive) => {
        const currentCollectionID = collectionID();

        if (wasActive && !active && currentCollectionID) {
          void revalidate(schemaDraftQuery.keyFor({ collectionID: currentCollectionID }));
        }
      }
    )
  );
  createEffect(() => {
    const selectedID = selectedEntryID();
    const availableID = availableEntryID();

    if (availableID) {
      setOpenedEntryID(availableID);
    } else if (selectedID && openedEntryID() === selectedID && !content.loading()) {
      setOpenedEntryID(null);
      navigate(`/${workspaceID()}`, { replace: true });
    }
  });
  createEffect(() => {
    const editor = editorInstance();
    const target = getSearchNavigationTarget(location.state) ?? sectionTarget();

    if (
      !editor ||
      !target ||
      target === handledSearchTarget() ||
      target.entryID !== selectedEntryID() ||
      !contentReady()
    ) {
      return;
    }

    queueMicrotask(() => {
      if (editorInstance() !== editor) return;
      if (scrollToSearchTarget(editor, target)) setHandledSearchTarget(target);
    });
  });

  return (
    <>
      <DeleteThreadDialog
        thread={threadDeletion()}
        loading={deletingThread()}
        onConfirm={deleteThread}
        onClose={() => !deletingThread() && setThreadDeletion(null)}
      />
      <Tip
        opened={showStartTip()}
        title="Start here"
        icon="i-lucide:pencil-line"
        text={getStartText(assistant.onboarding()?.template ?? "guide")}
        actions={startTipActions}
        anchor={getStartLine()?.element}
        placement="bottom-start"
        class="hidden"
        onOpen={() => assistant.trackTip("write_line")}
        onClose={() => assistant.closeTip("write_line")}
      />
      <CollaborativeEditorPane
        documentID={selectedEntryID()}
        availableDocumentID={availableEntryID()}
        editable={editable()}
        comments={comments()}
        suggesting={editorSuggesting()}
        ghostText={ghostText()}
        prompt={editorPrompt()}
        onBlockAdd={() => assistant.completeStep("add_block")}
        assistant={editorAssistant()}
        people={people}
        schemaFields={schemaFields()}
        loading={loading()}
        workspaceID={workspaceID()}
        user={currentSession()?.user}
        resourceLabel="entry"
        emptyTitle={emptyWorkspace() ? "No entries yet" : "No entry open"}
        emptyDescription={
          emptyWorkspace()
            ? "Create your first entry, or a collection to organize your entries."
            : "Select an entry in the explorer to start editing."
        }
        notFoundTitle="Entry not found"
        notFoundDescription="The entry was deleted or moved, or you don't have access to it."
        onBack={() => navigate(`/${workspaceID()}`)}
        onLoadStateChange={setDocumentLoadState}
        onEditor={(editor) => {
          // Debounced, but at most LIVE_STATUS_MAX_DELAY after the first change.
          const update = () => {
            const waited = Date.now() - (firstChange ??= Date.now());

            clearTimeout(updateTimer);
            updateTimer = setTimeout(
              () => {
                firstChange = undefined;
                setLiveDocument(editor.state.doc);
              },
              Math.min(LIVE_STATUS_DELAY, LIVE_STATUS_MAX_DELAY - waited)
            );
          };

          const trackLine = () => {
            const entryID = availableEntryID();
            const { parent } = editor.state.selection.$from;

            if (!editor.isFocused || !entryID || parent.type.name !== "paragraph") return;

            assistant.trackLine({ entryID, text: parent.textContent });
          };
          const trackFocus = (event: FocusEvent) => {
            assistant.setEditorFocused(event.type === "focusin");
          };
          const { dom } = editor.view;

          let updateTimer: ReturnType<typeof setTimeout> | undefined;
          let firstChange: number | undefined;

          setEditorInstance(editor);
          setLiveDocument(editor.state.doc);
          editor.on("update", update);
          editor.on("update", trackLine);
          assistant.setEditorFocused(dom.contains(document.activeElement));
          dom.addEventListener("focusin", trackFocus);
          dom.addEventListener("focusout", trackFocus);

          return () => {
            clearTimeout(updateTimer);
            editor.off("update", update);
            editor.off("update", trackLine);
            dom.removeEventListener("focusin", trackFocus);
            dom.removeEventListener("focusout", trackFocus);

            if (editorInstance() === editor) {
              setEditorInstance(null);
              setLiveDocument(null);
              assistant.setEditorFocused(false);
            }
          };
        }}
        initialTitle={content.entries.get({ entryID: availableEntryID() || "" })?.name}
        validateTitle={(title, entryID) => {
          return content.validateName({
            id: entryID,
            parentID: content.entries.get({ entryID })?.collectionID,
            kind: "entry",
            name: title
          });
        }}
        onTitleChange={(title, entryID) => {
          const entries = content.entriesCollection();
          const entry = entries.findOne({ id: entryID }, { reactive: false });

          if (entry && entry.name !== title) {
            entries.updateOne({ id: entry.id }, { $set: { name: title } });
          }
        }}
      />
    </>
  );
};

export { EditorPane };
