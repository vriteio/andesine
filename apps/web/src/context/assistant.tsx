import type { AssistantPromptKind, OnboardingStep } from "@andesine/contracts/entities";
import type { EditorPrompt } from "@andesine/editor";
import { createMediaQuery } from "@solid-primitives/media";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  type ParentComponent,
  useContext
} from "solid-js";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import { client } from "#web/lib/api";
import { getAvailablePagePath, getExtensionPages, resolvePageContext } from "#web/lib/extensions";
import { isOffline } from "#web/lib/offline";
import { useOpenPage } from "#web/pages/workspace/search-dialog/commands/use-open-page";
import { ASSISTANT_PROFILE } from "#web/lib/data/people";
import { useTextSuggestionsSetting } from "#web/lib/data/text-suggestions";
import {
  BLANK,
  type ChecklistStep,
  getBlockText,
  getEmptyEntryText,
  getPromptHint,
  getPromptText,
  TEMPLATE_TEXTS
} from "#web/lib/onboarding";

interface ShownPrompt {
  key: string;
  lineIDs: string[];
}
interface WrittenLine {
  entryID: string;
  text: string;
}
interface CollectionTip {
  step: "edit_schema" | "create_site";
  collectionID: string;
  path?: string;
}
interface ChecklistItem extends StepState {
  step: ChecklistStep;
}
interface AssistantContextValue {
  onboarding: Accessor<Onboarding | null>;
  checklist: Accessor<ChecklistItem[]>;
  promptStep: Accessor<OnboardingStep | undefined>;
  tipStep: Accessor<OnboardingStep | undefined>;
  collectionTip: Accessor<CollectionTip | undefined>;
  findCollectionTip(step: OnboardingStep): CollectionTip | undefined;
  editorPrompt: Accessor<EditorPrompt | undefined>;
  editorFocused: Accessor<boolean>;
  setEditorFocused(focused: boolean): void;
  trackLine(line: WrittenLine): void;
  request: Accessor<string>;
  suggestedRequest: Accessor<string | undefined>;
  completeStep(step: OnboardingStep): void;
  offerStep(step: OnboardingStep): void;
  trackTip(step: OnboardingStep): void;
  closeTip(step: OnboardingStep): void;
  skipStep(step: OnboardingStep): void;
  skipOnboarding(): void;
  restartOnboarding: Accessor<(() => Promise<void>) | undefined>;
}
interface ShownReply {
  step: OnboardingStep;
  place: "block" | "hint";
}

type Onboarding = NonNullable<Awaited<ReturnType<typeof client.assistant.onboarding.get>>>;
type StepState = Onboarding["steps"][number];

const UPDATE_DELAY = 2000;
const RETRY_DELAY = 30_000;
const MAX_PROMPT_LINES = 3;
const MIN_LINE_LENGTH = 4;
const MAX_LINE_LENGTH = 1000;
const MAX_SUBJECT_LENGTH = 40;
const MENU_ITEMS: Partial<Record<OnboardingStep, string>> = {
  add_block: "Bullet list",
  ask_assistant: `Ask ${ASSISTANT_PROFILE.name}`,
  edit_entry: `Ask ${ASSISTANT_PROFILE.name}`
};
const SHOWN_PROMPT_KEY = "onboarding-prompt";
const PAGES_EXTENSION_NAME = "andesine/pages";
const AGENT_RULES_COLLECTION_NAME = "Agent rules";
const SUBJECT_KEY = "onboarding-subject";
const RESTART_KEY = "onboarding-restart";

const readStored = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    // Storage can be unavailable.
    return null;
  }
};
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable.
  }
};
const getSubjectKey = (workspaceID: string) => `${SUBJECT_KEY}:${workspaceID}`;
const readShownPrompt = (key: string): ShownPrompt => {
  const shown: ShownPrompt | null = JSON.parse(readStored(SHOWN_PROMPT_KEY) || "null");

  return shown?.key === key ? shown : { key, lineIDs: [] };
};
const saveRestart = (workspaceID: string) => {
  try {
    sessionStorage.setItem(RESTART_KEY, workspaceID);
  } catch {
    // Storage can be unavailable.
  }
};
const takeRestart = (workspaceID: string): boolean => {
  try {
    const isRequested = sessionStorage.getItem(RESTART_KEY) === workspaceID;

    if (isRequested) sessionStorage.removeItem(RESTART_KEY);

    return isRequested;
  } catch {
    return false;
  }
};

const AssistantContext = createContext<AssistantContextValue>();
const AssistantProvider: ParentComponent = (props) => {
  const palette = usePalette();
  const {
    content,
    currentWorkspace,
    subscribeToUpdates,
    switchWorkspace,
    workspaceID,
    workspaces
  } = useWorkspace();
  const openPage = useOpenPage();
  const { textSuggestions } = useTextSuggestionsSetting();
  const isDesktop = createMediaQuery("(min-width: 768px)");
  // Undefined until the first check.
  const [onboarding, setOnboarding] = createSignal<Onboarding | null>();
  const [subject, setSubject] = createSignal<string>();
  const [shownReply, setShownReply] = createSignal<ShownReply>();
  const [offeredStep, setOfferedStep] = createSignal<OnboardingStep>();
  const [closedTips, setClosedTips] = createSignal<OnboardingStep[]>([]);
  const [tipsPaused, setTipsPaused] = createSignal(false);
  const [isRestarted, setRestarted] = createSignal(false);
  const [editorFocused, setEditorFocused] = createSignal(false);
  const isAdmin = () => Boolean(currentWorkspace()?.admin);
  // The workspace list reloads often; only a new value restarts the onboarding.
  const isAdminMemo = createMemo(isAdmin);
  const checklist = createMemo(() => {
    const items = (onboarding()?.steps ?? []).flatMap(({ step, ...state }) => {
      return step === "invite" ? [] : [{ ...state, step }];
    });

    return items.some(({ done }) => !done) ? items : [];
  });
  const texts = () => TEMPLATE_TEXTS[onboarding()?.template ?? "guide"];
  const getSiteSetupPath = (collectionID: string) => {
    const ids = resolvePageContext({ collectionID });
    const paths = getExtensionPages("collection")
      .filter(({ extension }) => extension.name === PAGES_EXTENSION_NAME)
      .map(({ extension, page }) => {
        return getAvailablePagePath(workspaceID(), extension.extensionID, page, ids);
      });

    return paths.find((path) => path !== null);
  };
  const findCollectionTip = (step: OnboardingStep): CollectionTip | undefined => {
    const hasTip = step === "edit_schema" || step === "create_site";

    if (!hasTip) return undefined;

    const { schemaCollection } = texts();
    const collections = content.collections.getInParent({ parentID: null }).filter(({ id }) => {
      const isGuide = id === currentWorkspace()?.exampleCollectionID;

      return !isGuide && !content.collections.isBuiltIn({ collectionID: id });
    });

    if (step === "create_site") {
      for (const { id } of collections) {
        const path = getSiteSetupPath(id);

        if (path) return { step, collectionID: id, path };
      }

      return undefined;
    }

    const collection = collections.find(({ name }) => name === schemaCollection) ?? collections[0];

    return collection && { step, collectionID: collection.id };
  };
  const canShowTip = (step: OnboardingStep) => {
    // On mobile, only the first step has a tip, as its prompt shows once the editor is focused.
    const isSupported = isDesktop() || step === "write_line";

    return isSupported && !tipsPaused() && !closedTips().includes(step);
  };
  const hasOnlyTip = (step: OnboardingStep) => {
    return isDesktop() && (step === "publish" || Boolean(findCollectionTip(step)));
  };
  const promptStep = createMemo(() => {
    const steps = (onboarding()?.steps ?? []).filter(({ done, step }) => {
      return !done && (!hasOnlyTip(step) || canShowTip(step));
    });
    const offered = steps.find(({ step }) => step === offeredStep());

    return (offered ?? steps.find(({ prompted }) => prompted))?.step;
  });
  const tipStep = () => {
    const step = promptStep();

    return step && !palette.opened() && canShowTip(step) ? step : undefined;
  };
  const collectionTip = createMemo(() => {
    const step = promptStep();

    return step && isDesktop() ? findCollectionTip(step) : undefined;
  });
  const request = () => {
    const text = texts().request.replace(BLANK, subject() ?? texts().subject);

    return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  };

  let checkID = 0;
  let answer: string | undefined;
  let isAnswerFinished = false;
  let earlierSteps: OnboardingStep[] = [];
  let shownTips: OnboardingStep[] = [];
  let writtenLine: WrittenLine | undefined;
  let recorded: Promise<void> = Promise.resolve();
  let updateTimer: ReturnType<typeof setTimeout> | undefined;

  const record = (
    kind: AssistantPromptKind,
    action: "shown" | "accepted" | "dismissed" | "skipped"
  ) => {
    // A check in flight can still have the old state.
    checkID += 1;
    recorded = client.assistant.onboarding.record({ kind, action }).catch((error: unknown) => {
      console.error("Failed to save the onboarding step", error);
    });
  };
  const updateStep = (step: OnboardingStep, changes: Partial<StepState>) => {
    setOnboarding((current) => {
      return (
        current && {
          ...current,
          steps: current.steps.map((state) => {
            return state.step === step ? { ...state, ...changes } : state;
          })
        }
      );
    });
  };
  const completeStep = (step: OnboardingStep, action: "accepted" | "skipped" = "accepted") => {
    const isOpen = onboarding()?.steps.some((state) => state.step === step && !state.done);

    if (!isOpen) return;

    updateStep(step, { done: true });
    setTipsPaused(action === "skipped");
    record(step, action);
  };
  const trackLine = (line: WrittenLine) => {
    if (line.text.length < MIN_LINE_LENGTH || line.text.startsWith("/")) return;

    writtenLine = line;
    completeStep("write_line");

    const { collectionID } = content.entries.get({ entryID: line.entryID }) ?? {};
    const collection = collectionID ? content.collections.get({ collectionID }) : undefined;

    if (collectionID !== currentWorkspace()?.exampleCollectionID) completeStep("edit_entry");
    // At once, as typed text sends no update.
    if (collection?.name === AGENT_RULES_COLLECTION_NAME) completeStep("write_rule");
  };
  const dismissPrompt = (step: OnboardingStep) => {
    setOfferedStep(undefined);
    updateStep(step, { prompted: false });
    record(step, "dismissed");
  };
  const offerStep = (step: OnboardingStep) => {
    // Its prompt can show on new lines again.
    store(SHOWN_PROMPT_KEY, "");
    setTipsPaused(false);
    setClosedTips((steps) => steps.filter((closed) => closed !== step));
    setOfferedStep(step);
  };
  const trackTip = (step: OnboardingStep) => {
    if (shownTips.includes(step)) return;

    shownTips = [...shownTips, step];
    record(step, "shown");
  };
  const closeTip = (step: OnboardingStep) => {
    // The first step goes on with a prompt in the editor.
    if (step !== "write_line") setOfferedStep(undefined);

    setTipsPaused(true);
    setClosedTips((steps) => [...steps, step]);
  };
  const skipStep = (step: OnboardingStep) => {
    earlierSteps = [...earlierSteps, step];
    completeStep(step, "skipped");
  };
  const skipOnboarding = () => {
    setOnboarding(null);
    record("checklist", "dismissed");
  };
  const loadSubject = async ({ entryID, text }: WrittenLine) => {
    const id = workspaceID();

    let loaded = "";

    answer = text;

    try {
      const deltas = await client.assistant.complete({
        entryID,
        title: "",
        before: `${texts().question}\n${text.slice(0, MAX_LINE_LENGTH)}`,
        after: "",
        kind: "onboarding",
        request: texts().request
      });

      for await (const delta of deltas) loaded += delta;

      loaded = loaded.trim();

      // The member can write more, or switch workspaces, while it loads.
      const isCurrent = answer === text && workspaceID() === id;

      if (!isCurrent || !loaded || loaded.length > MAX_SUBJECT_LENGTH) return;

      setSubject(loaded);
      store(getSubjectKey(id), loaded);
    } catch {}
  };
  const loadWrittenSubject = (isFinished: boolean) => {
    if (!writtenLine || isAnswerFinished) return;

    const canLoad = palette.available() && textSuggestions();

    isAnswerFinished = isFinished;

    if (canLoad && writtenLine.text !== answer) void loadSubject(writtenLine);
  };
  const suggestedRequest = () => {
    const isOpen = onboarding()?.steps.some(({ step, done, prompted }) => {
      return step === "ask_assistant" && !done && prompted;
    });

    return isOpen ? request() : undefined;
  };
  const getPromptKey = (step: OnboardingStep) => `${workspaceID()}:${step}`;
  const showPrompt = (step: OnboardingStep, lineID: string) => {
    const shown = readShownPrompt(getPromptKey(step));
    const maxLines = step === "invite" ? 1 : MAX_PROMPT_LINES;

    if (shown.lineIDs.includes(lineID)) return;

    if (shown.lineIDs.length >= maxLines) {
      dismissPrompt(step);

      return;
    }

    if (!shown.lineIDs.length) record(step, "shown");

    store(SHOWN_PROMPT_KEY, JSON.stringify({ ...shown, lineIDs: [...shown.lineIDs, lineID] }));
  };
  const editorPrompt = createMemo((): EditorPrompt | undefined => {
    const step = promptStep();
    const template = onboarding()?.template;

    if (!step || !template || hasOnlyTip(step)) return undefined;

    const steps = onboarding()!.steps;
    const previous = steps[steps.findIndex((state) => state.step === step) - 1];
    const isDoneNow = previous?.done && !earlierSteps.includes(previous.step);
    const input = {
      step,
      template,
      isDesktop: isDesktop(),
      previousStep: isDoneNow ? previous.step : undefined
    };

    const isUnseen = () => !readShownPrompt(getPromptKey(step)).lineIDs.length;
    const replyPlace = () => {
      const reply = shownReply();

      return reply?.step === step ? reply.place : undefined;
    };

    const textInput = {
      ...input,
      assistantAvailable: palette.available(),
      replied: Boolean(replyPlace())
    };

    return {
      text: getPromptText(textInput),
      emptyEntryText:
        step === "edit_entry" ? getEmptyEntryText(input, palette.available()) : undefined,
      getTextEnd: (isInList) => {
        return step === "invite"
          ? undefined
          : getPromptText({ ...textInput, atTextEnd: true, isInList });
      },
      menuItem: step === "add_block" || palette.available() ? MENU_ITEMS[step] : undefined,
      getBlockText: (isNextItem) => {
        const isNewBlock = input.previousStep === "add_block" && isUnseen();

        if (isNewBlock) return getBlockText(step, isNextItem);

        // On desktop, text suggestions use these lines.
        return isDesktop()
          ? undefined
          : getPromptText({ ...textInput, atTextEnd: true, replied: true });
      },
      getHint: (isInList) => {
        return isUnseen() ? getPromptHint(input, replyPlace() === "block", isInList) : undefined;
      },
      onReplyShown: (place) => {
        loadWrittenSubject(false);
        if (!replyPlace()) setShownReply({ step, place });
      },
      onShown: (lineID) => {
        showPrompt(step, lineID);
        loadWrittenSubject(true);
      },
      onSkip: () => {
        skipStep(step);
        // Unlike after a closed tip, the next one can show.
        setTipsPaused(false);
      },
      onSkipOnboarding: skipOnboarding
    };
  });
  // Not a query, as recorded steps change it locally first.
  const check = async () => {
    const isEnded = onboarding() === null;
    const isPaused = isOffline() || document.visibilityState === "hidden";

    if (!isAdmin() || isEnded || isPaused) return;

    await recorded;

    const id = (checkID += 1);

    try {
      const result = await client.assistant.onboarding.get();

      if (id !== checkID) return;

      if (onboarding() === undefined) {
        earlierSteps = result?.steps.filter(({ done }) => done).map(({ step }) => step) ?? [];
      }

      const openSteps = onboarding()?.steps.filter(({ done }) => !done) ?? [];
      const hasProgress = result?.steps.some(({ step, done }) => {
        return done && openSteps.some((state) => state.step === step);
      });

      if (hasProgress) setTipsPaused(false);

      setOnboarding(result);
    } catch (error) {
      console.error("Failed to load the onboarding", error);

      // Nothing shows before the first result.
      if (id === checkID && onboarding() === undefined) scheduleCheck(RETRY_DELAY);
    }
  };
  const scheduleCheck = (delay = UPDATE_DELAY) => {
    clearTimeout(updateTimer);
    updateTimer = setTimeout(check, delay);
  };
  const reset = () => {
    checkID += 1;
    answer = undefined;
    writtenLine = undefined;
    setOnboarding(undefined);
    setSubject(readStored(getSubjectKey(workspaceID())) || undefined);
    isAnswerFinished = Boolean(subject());
    setShownReply(undefined);
    setOfferedStep(undefined);
    setClosedTips([]);
    setTipsPaused(false);
    shownTips = [];
    void check();
  };
  const restart = async () => {
    try {
      // A pending skip must not end the new start.
      await recorded;
      await client.assistant.onboarding.restart();
      store(SHOWN_PROMPT_KEY, "");
      store(getSubjectKey(workspaceID()), "");
      reset();
      setRestarted(true);
    } catch (error) {
      console.error("Failed to start the onboarding again", error);
    }
  };
  const restartOnboarding = () => {
    const workspace = currentWorkspace();

    if (!workspace || isOffline()) return undefined;
    if (workspace.admin) return onboarding() === null ? restart : undefined;

    const ownWorkspace = workspaces()?.find(({ admin, userID }) => {
      return admin && userID === workspace.userID;
    });

    if (!ownWorkspace) return undefined;

    return () => {
      saveRestart(ownWorkspace.id);

      return switchWorkspace(ownWorkspace.id, ownWorkspace.userID);
    };
  };

  createEffect(
    on([workspaceID, isAdminMemo], () => {
      reset();

      if (isAdmin() && takeRestart(workspaceID())) void restart();
    })
  );
  createEffect(() => {
    if (!isRestarted() || content.loading()) return;

    const collectionID = currentWorkspace()?.exampleCollectionID;
    const [entry] = collectionID ? content.entries.getInCollection({ collectionID }) : [];

    setRestarted(false);

    if (entry) openPage(entry.id);
  });
  createEffect(() => {
    if (palette.opened()) completeStep("open_palette");
  });
  // At once, as the new entry opens before the next check.
  createEffect(
    on(content.entries.getLastCreatedID, (entryID) => {
      const entry = entryID ? content.entries.get({ entryID }) : undefined;
      const isHidden = content.collections.isHidden({ collectionID: entry?.collectionID ?? null });

      if (entry && !isHidden) completeStep("new_entry");
    })
  );
  createEffect(
    on(content.collections.getLastCreatedID, (collectionID) => {
      if (collectionID) completeStep("add_collection");
    })
  );
  createEffect(() => {
    const handleFocus = () => scheduleCheck();

    // For steps done elsewhere, e.g. connecting an AI app, and updates missed while hidden.
    window.addEventListener("focus", handleFocus);
    onCleanup(() => window.removeEventListener("focus", handleFocus));
  });
  createEffect(on(isOffline, (offline) => !offline && scheduleCheck(), { defer: true }));
  onCleanup(subscribeToUpdates(() => scheduleCheck()));
  onCleanup(() => {
    checkID += 1;
    clearTimeout(updateTimer);
  });

  return (
    <AssistantContext.Provider
      value={{
        onboarding: () => onboarding() ?? null,
        checklist,
        promptStep,
        tipStep,
        collectionTip,
        findCollectionTip,
        editorPrompt,
        editorFocused,
        setEditorFocused,
        trackLine,
        request,
        suggestedRequest,
        completeStep,
        offerStep,
        trackTip,
        closeTip,
        skipStep,
        skipOnboarding,
        restartOnboarding
      }}
    >
      {props.children}
    </AssistantContext.Provider>
  );
};
const useAssistant = () => useContext(AssistantContext)!;

export { AssistantProvider, useAssistant };
export type { CollectionTip };
