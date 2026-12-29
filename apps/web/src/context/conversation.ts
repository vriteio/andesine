import type {
  AssistantCommand,
  AssistantContext,
  AssistantMessage
} from "@andesine/contracts/entities";
import { toPlainPrompt } from "@andesine/editor/prompt";
import { ORPCError } from "@orpc/client";
import { revalidate } from "@solidjs/router";
import {
  type Accessor,
  createContext,
  createEffect,
  createSignal,
  on,
  onCleanup,
  type Setter,
  useContext
} from "solid-js";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { client } from "#web/lib/api";
import { conversationsQuery } from "#web/lib/data/assistant";
import { ASSISTANT_PROFILE } from "#web/lib/data/people";
import { isOffline } from "#web/lib/offline";

interface AssistantRequest {
  conversationID?: string;
  content: string;
  context: AssistantContext;
  commands: AssistantCommand[];
}
interface QueuedRequest extends AssistantRequest {
  answerID: string;
}
interface Conversation {
  inline: boolean;
  id: Accessor<string | undefined>;
  messages: Accessor<AssistantMessage[]>;
  running: Accessor<boolean>;
  sending: Accessor<boolean>;
  /** The request that starts a conversation, until the server has it. */
  pending: Accessor<string | undefined>;
  queued: Accessor<QueuedRequest | undefined>;
  editQueued(): void;
  draft: Accessor<string>;
  setDraft: Setter<string>;
  updatedAt(): number;
  start(content?: string): void;
  load(id: string): Promise<boolean>;
  send(content: string, commands: AssistantCommand[], updated?: AssistantContext): Promise<void>;
  sendQueued(answer: AssistantMessage): Promise<void>;
  putMessage(message: AssistantMessage): void;
  stop(): Promise<void>;
  decide(message: AssistantMessage, action: "apply" | "dismiss"): Promise<void>;
  rewind(request: AssistantMessage): Promise<void>;
  deleteConversation(): Promise<void>;
}
interface ConversationOptions {
  clientID: string;
  inline?: boolean;
  queue: Accessor<QueuedRequest[]>;
  setQueue: Setter<QueuedRequest[]>;
  target?: Accessor<AssistantTarget | undefined>;
  openEntryID: Accessor<string | undefined>;
  isShown(): boolean;
  receive(message: AssistantMessage): void;
  openAnswer(conversationID: string): void;
  onDelete?(): void;
}

type AssistantTarget = Omit<AssistantContext, "entryID" | "isUpdate">;

const CHECK_INTERVAL = 5000;

const ConversationContext = createContext<Conversation>();
const createConversation = (options: ConversationOptions): Conversation => {
  const notify = useNotify();
  const { workspaceID } = useWorkspace();
  const [messages, setMessages] = createSignal<AssistantMessage[]>([]);
  const [sending, setSending] = createSignal(false);
  const [pending, setPending] = createSignal<string>();
  const [draft, setDraft] = createSignal("");
  const conversationID = () => messages()[0]?.conversationID;
  const runningAnswer = () => messages().find(({ state }) => state === "running");
  const running = () => Boolean(runningAnswer());
  const queued = () => {
    return options.queue().find((request) => request.conversationID === conversationID());
  };

  let updatedAt = 0;
  /** Changes on navigation, so a late response can't replace the conversation. */
  let viewID = 0;
  let sentTarget: AssistantTarget | undefined;

  const reportError = (error: unknown, text: string) => {
    console.error(error);
    notify({ type: "error", text: error instanceof ORPCError ? error.message : text });
  };
  const removeQueued = (id?: string) => {
    options.setQueue((current) => current.filter(({ conversationID }) => conversationID !== id));
  };
  const addToDraft = (content: string) => {
    setDraft((current) => [content, current].filter(Boolean).join("\n\n"));
  };
  const sendRequest = async (request: AssistantRequest): Promise<boolean> => {
    const { conversationID: id, ...input } = request;
    const startedViewID = viewID;

    setSending(true);

    try {
      const sent = await client.assistant.conversations.send({
        id,
        clientID: options.clientID,
        ...input
      });

      void revalidate(conversationsQuery.key);

      const isLeft = id !== conversationID() || (!id && startedViewID !== viewID);

      if (isLeft) return false;

      updatedAt = Date.now();
      setMessages((current) => {
        const isShown = ({ id }: AssistantMessage) => current.some((message) => message.id === id);

        return [
          ...current.map((message) => sent.find(({ id }) => id === message.id) ?? message),
          ...sent.filter((message) => !isShown(message))
        ];
      });

      return true;
    } catch (error) {
      reportError(error, "Failed to send the request");

      throw error;
    } finally {
      setSending(false);
    }
  };
  const sendQueued = async ({ id, state }: AssistantMessage) => {
    const next = options.queue().find(({ answerID }) => answerID === id);

    if (!next || state === "running") return;

    const { answerID: _answerID, ...request } = next;

    removeQueued(next.conversationID);

    try {
      await sendRequest(request);
    } catch {
      if (next.conversationID === conversationID()) addToDraft(next.content);
      // The next load sends it again.
      else options.setQueue((current) => [...current, next]);
    }
  };
  const putMessage = (message: AssistantMessage) => {
    if (message.conversationID !== conversationID()) return;

    const wasRunning = running();
    const shown = messages().find(({ id }) => id === message.id);

    // The run goes on for a moment after a stop.
    if (message.state === "running" && shown?.state !== "running") return;

    updatedAt = Date.now();
    setMessages((current) => current.map((item) => (item.id === message.id ? message : item)));

    if (!wasRunning || running() || queued()) return;

    void revalidate(conversationsQuery.key);

    const isFailed = message.state === "failed" || message.state === "limited";

    if (!options.isShown() && message.state !== "stopped") {
      const request = messages()[messages().findIndex(({ id }) => id === message.id) - 1];

      notify({
        type: isFailed ? "error" : "success",
        icon: isFailed ? undefined : "i-andesine:ande bg-gradient-to-tr",
        text: `${ASSISTANT_PROFILE.name} ${isFailed ? "couldn't finish" : "answered"}`,
        description: request && toPlainPrompt(request.content),
        onOpen: () => options.openAnswer(message.conversationID)
      });
    }
  };
  const start = (content = "") => {
    viewID += 1;
    setMessages([]);
    setPending(undefined);
    setDraft(content);
  };
  const load = async (id: string) => {
    viewID += 1;

    const startedViewID = viewID;

    try {
      const loaded = await client.assistant.conversations.get({ id });

      if (startedViewID !== viewID) return false;

      updatedAt = Date.now();
      setMessages(loaded);
      // Events can be missed while it was closed.
      for (const message of loaded) void sendQueued(message);

      return true;
    } catch (error) {
      reportError(error, "Failed to load the conversation");

      return false;
    }
  };
  const send: Conversation["send"] = async (content, commands, updated) => {
    const entryID = options.openEntryID();
    const id = conversationID();
    const answer = runningAnswer();
    const target = options.target?.();
    // Only at first, as the answer can change the text.
    const isNewTarget = !id || target !== sentTarget;
    const context = updated
      ? { ...updated, isUpdate: true }
      : { entryID, isUpdate: false, ...(entryID && isNewTarget && target) };

    if (id && answer) {
      const text = [queued()?.content, content].filter(Boolean).join("\n\n");

      removeQueued(id);
      options.setQueue((current) => [
        ...current,
        { answerID: answer.id, conversationID: id, content: text, context, commands }
      ]);
      sentTarget = target;
      setDraft("");

      return;
    }

    // A conversation that still loads would replace this one.
    viewID += 1;

    const startedViewID = viewID;
    // The inline prompt has no other place that shows the request.
    const isPending = !id && !options.inline;

    if (isPending) {
      setPending(content);
      setDraft("");
    }

    try {
      const isShown = await sendRequest({ conversationID: id, content, context, commands });

      sentTarget = target;

      if (isShown && !updated && !isPending) setDraft("");
    } catch {
      // Already reported.
      if (isPending && startedViewID === viewID) addToDraft(content);
    } finally {
      setPending(undefined);
    }
  };
  const editQueued = () => {
    const request = queued();

    if (!request) return;

    removeQueued(request.conversationID);
    addToDraft(request.content);
  };
  const stop = async () => {
    const id = conversationID();

    if (!id) return;

    try {
      await client.assistant.conversations.stop({ id });

      const finishedAt = new Date().toISOString();
      const answer = runningAnswer();

      if (answer?.conversationID === id) {
        options.receive({ ...answer, state: "stopped", finishedAt });
      }
    } catch (error) {
      reportError(error, "Failed to stop the answer");
    }
  };
  const decide = async ({ id }: AssistantMessage, action: "apply" | "dismiss") => {
    const { applyProposal, dismissProposal } = client.assistant.conversations;

    try {
      putMessage(await (action === "apply" ? applyProposal : dismissProposal)({ messageID: id }));
    } catch (error) {
      reportError(error, `Failed to ${action} the changes`);
    }
  };
  const rewind = async ({ id, conversationID: rewoundID, content }: AssistantMessage) => {
    try {
      await client.assistant.conversations.rewind({ messageID: id });
      void revalidate(conversationsQuery.key);

      if (rewoundID !== conversationID()) return;

      setMessages((current) => {
        const index = current.findIndex((message) => message.id === id);

        return index < 0 ? current : current.slice(0, index);
      });
      setDraft(content);
    } catch (error) {
      reportError(error, "Failed to rewind the conversation");
    }
  };
  const deleteConversation = async () => {
    const id = conversationID();

    if (!id) return;

    try {
      await client.assistant.conversations.delete({ id });
      removeQueued(id);
      void revalidate(conversationsQuery.key);

      if (id !== conversationID()) return;

      setMessages([]);
      options.onDelete?.();
    } catch (error) {
      reportError(error, "Failed to delete the conversation");
    }
  };

  createEffect(
    on(
      workspaceID,
      () => {
        viewID += 1;
        setMessages([]);
      },
      { defer: true }
    )
  );
  // Events sent while disconnected are missed.
  createEffect(() => {
    if (!running()) return;

    const interval = setInterval(async () => {
      const id = conversationID();

      if (!id || isOffline() || Date.now() - updatedAt < CHECK_INTERVAL) return;

      try {
        const answer = (await client.assistant.conversations.get({ id })).at(-1);

        if (answer) options.receive(answer);
      } catch (error) {
        console.error("Failed to check the conversation", error);
      }
    }, CHECK_INTERVAL);

    onCleanup(() => clearInterval(interval));
  });

  return {
    inline: Boolean(options.inline),
    id: conversationID,
    messages,
    running,
    sending,
    pending,
    queued,
    editQueued,
    draft,
    setDraft,
    updatedAt: () => updatedAt,
    start,
    load,
    send,
    sendQueued,
    putMessage,
    stop,
    decide,
    rewind,
    deleteConversation
  };
};
const useConversation = () => useContext(ConversationContext)!;

export { ConversationContext, createConversation, useConversation };
export type { AssistantTarget, Conversation, QueuedRequest };
