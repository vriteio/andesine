import type { AssistantMessage } from "@andesine/contracts/entities";
import { useParams } from "@solidjs/router";
import {
  type Accessor,
  createContext,
  createEffect,
  createSignal,
  on,
  onCleanup,
  type ParentComponent,
  type Setter,
  useContext
} from "solid-js";
import {
  type AssistantTarget,
  type Conversation,
  ConversationContext,
  createConversation,
  type QueuedRequest
} from "#web/context/conversation";
import { useWorkspace } from "#web/context/workspace";
import { isOffline } from "#web/lib/offline";
import { generateUUID } from "#web/lib/primitives";

interface PaletteRequest {
  content?: string;
}
interface PaletteContextValue {
  opened: Accessor<boolean>;
  open(request?: PaletteRequest): void;
  close(): void;
  target: Accessor<AssistantTarget | undefined>;
  openPrompt(target: AssistantTarget): void;
  closePrompt(): void;
  prompt: Conversation;
  continuePrompt(id: string): Promise<void>;
  available: Accessor<boolean>;
  clientID: string;
  conversing: Accessor<boolean>;
  setConversing: Setter<boolean>;
  openEntryID: Accessor<string | undefined>;
  startConversation(request?: PaletteRequest): void;
  openConversation(id: string): Promise<void>;
}

const REOPEN_WINDOW = 10 * 60 * 1000;
const MAX_SELECTION_LENGTH = 5000;
const MAX_BLOCKS = 100;

const PaletteContext = createContext<PaletteContextValue>();
const PaletteProvider: ParentComponent = (props) => {
  const params = useParams<{ slug?: string }>();
  const { currentWorkspace, subscribeToUpdates, workspaceID } = useWorkspace();
  const [opened, setOpened] = createSignal(false);
  const [conversing, setConversing] = createSignal(false);
  const [queue, setQueue] = createSignal<QueuedRequest[]>([]);
  const [target, setTarget] = createSignal<AssistantTarget>();
  const clientID = generateUUID();
  const available = () => {
    const workspace = currentWorkspace();

    return Boolean(
      workspace?.assistant.configured && workspace.assistant.enabled && !workspace.guest
    );
  };
  const openEntryID = () => (params.slug?.startsWith("ent_") ? params.slug : undefined);

  let promptBlockIDs: string[] = [];

  const receive = (message: AssistantMessage) => {
    const owner = message.conversationID === prompt.id() ? prompt : conversation;

    conversation.putMessage(message);
    prompt.putMessage(message);
    void owner.sendQueued(message);
  };
  const openAnswer = async (id: string) => {
    await openConversation(id);
    open();
  };
  const shared = { clientID, queue, setQueue, openEntryID, receive, openAnswer };
  const conversation = createConversation({
    ...shared,
    isShown: opened,
    onDelete: () => setConversing(false)
  });
  const prompt = createConversation({
    ...shared,
    inline: true,
    target,
    isShown: () => Boolean(target())
  });
  const startConversation = ({ content }: PaletteRequest = {}) => {
    conversation.start(content);
    setConversing(true);
  };
  const openConversation = async (id: string) => {
    if (id === prompt.id()) prompt.start();
    if (await conversation.load(id)) setConversing(true);
  };
  const open = (request?: PaletteRequest) => {
    if (isOffline()) return;

    setTarget(undefined);

    if (request) {
      startConversation(request);
    } else if (!opened()) {
      const isRecent = Date.now() - conversation.updatedAt() < REOPEN_WINDOW;
      const isKept = conversation.messages().length > 0 && (conversation.running() || isRecent);

      setConversing((current) => current && isKept);
    }

    setOpened(true);
  };
  const openPrompt = ({ selection, blockIDs }: AssistantTarget) => {
    if (isOffline()) return;

    const isSameText = promptBlockIDs.some((id) => blockIDs?.includes(id));

    if (!prompt.running() || !isSameText) prompt.start();

    promptBlockIDs = blockIDs ?? [];
    setTarget({
      selection: selection?.slice(0, MAX_SELECTION_LENGTH),
      blockIDs: blockIDs?.slice(0, MAX_BLOCKS)
    });
  };
  const closePrompt = () => setTarget(undefined);
  const continuePrompt = async (id: string) => {
    const isLoaded = await prompt.load(id);

    if (isLoaded && id === conversation.id()) {
      conversation.start();
      setConversing(false);
    }
  };

  createEffect(
    on(
      workspaceID,
      () => {
        setQueue([]);
        setConversing(false);
        setOpened(false);
        setTarget(undefined);
      },
      { defer: true }
    )
  );
  onCleanup(
    subscribeToUpdates((event) => {
      if (event.action === "assistant-message:update") receive(event.data);
    })
  );

  return (
    <PaletteContext.Provider
      value={{
        opened: () => opened() && !isOffline(),
        open,
        close: () => {
          setOpened(false);
          setTarget(undefined);
        },
        target,
        openPrompt,
        closePrompt,
        prompt,
        continuePrompt,
        available,
        clientID,
        conversing,
        setConversing,
        openEntryID,
        startConversation,
        openConversation
      }}
    >
      <ConversationContext.Provider value={conversation}>
        {props.children}
      </ConversationContext.Provider>
    </PaletteContext.Provider>
  );
};
const usePalette = () => useContext(PaletteContext)!;

export { PaletteProvider, usePalette };
