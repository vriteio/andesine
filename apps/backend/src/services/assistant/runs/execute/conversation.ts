import { type AssistantMessage } from "@andesine/contracts/entities";
import { assistantConversations, assistantMessages } from "@andesine/server/database";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { type ToolSet, dynamicTool, jsonSchema } from "ai";
import { and, asc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { db, redis } from "#backend/lib/adapters";
import { capture } from "#backend/lib/analytics";
import {
  CONVERSATION_RULES,
  createConversationMessages,
  createPageTool,
  formatOnboarding,
  getCommandKey,
  isRunning,
  loadConversationScope,
  MAX_STEPS_TITLE_LENGTH,
  type PromptEntry,
  STEPS_TITLE_INSTRUCTIONS,
  TITLE_INSTRUCTIONS,
  toMessage
} from "#backend/lib/assistant";
import { resolveUserAuthorization } from "#backend/lib/auth/user-authorization";
import { loadOnboarding, PROMPTS_DURATION_MS } from "#backend/lib/onboarding";
import { isAdminAuthorization, type SessionData } from "#backend/lib/policy";
import { type ConversationRunJobData } from "#backend/lib/queue";
import { Entries } from "#backend/services/entries";
import { generateTitle } from "./generate-title";
import { isLimitError, runAssistant, type RunContext, type RunProgress } from "./run";
import { shortenHistory } from "./shorten-history";

interface CommandCall {
  clientID: string;
  callID: string;
  command: string;
  input?: string;
}
interface ConversationRunContext extends RunContext {
  onMessage(memberID: string, message: AssistantMessage): void;
  onCommand(memberID: string, call: CommandCall): void;
}

const PROGRESS_INTERVAL_MS = 120;
const STOP_CHECK_INTERVAL_MS = 1000;
const RENAME_AFTER_MS = 60 * 60 * 1000;
const COMMAND_TIMEOUT_MS = 15_000;
const COMMAND_CHECK_INTERVAL_MS = 150;
const COMMAND_TOOL = "use_app";
const FAILURE_REPLY = "I couldn't finish this. Try again.";
const LIMIT_REPLY = "This workspace reached its monthly AI limit.";

const loadOpenEntry = async (auth: SessionData, id: string): Promise<PromptEntry | null> => {
  try {
    const { name, blocks = [] } = await Entries.get({ auth, id, format: "blocks" });

    return { id, name, blocks };
  } catch (error) {
    if (error instanceof ORPCError && ["NOT_FOUND", "FORBIDDEN"].includes(error.code)) return null;

    throw error;
  }
};
const waitForCommand = async (key: string, signal?: AbortSignal): Promise<string> => {
  const deadline = Date.now() + COMMAND_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const result = await redis.getDel(key);

    if (result !== null) return result;

    await wait(COMMAND_CHECK_INTERVAL_MS, undefined, { signal });
  }

  return "The app didn't answer. The member may have closed it.";
};
const createCommandTool = (
  { commands, clientID }: ConversationRunJobData,
  memberID: string,
  onCommand: ConversationRunContext["onCommand"]
): ToolSet => {
  if (!commands.length) return {};

  const list = commands.map(({ id, description, input }) => {
    return `- ${id}: ${description}${input ? ` Input: ${input}` : ""}`;
  });

  return {
    [COMMAND_TOOL]: dynamicTool({
      description: `Runs a command in the member's open app. Use it only when they ask for what it does. The commands:\n${list.join("\n")}`,
      inputSchema: jsonSchema({
        type: "object",
        properties: {
          command: { type: "string", enum: commands.map(({ id }) => id) },
          input: { type: "string" }
        },
        required: ["command"]
      }),
      execute: (toolInput, { abortSignal }) => {
        const { command, input } = toolInput as { command: string; input?: string };
        const callID = randomUUID();

        onCommand(memberID, { clientID, callID, command, input });

        return waitForCommand(getCommandKey(toUUID(memberID), callID), abortSignal);
      }
    })
  };
};
const answerConversation = async (
  { onMessage, onCommand, ...context }: ConversationRunContext,
  job: ConversationRunJobData
): Promise<void> => {
  const { workspaceID, userID } = context;
  const { memberID } = job;
  const isAnswer = eq(assistantMessages.id, toUUID(job.messageID));
  const isStarted = and(isAnswer, eq(assistantMessages.state, "running"));
  const stop = new AbortController();
  const signal = AbortSignal.any([context.signal, stop.signal]);
  const [[conversation], rows] = await Promise.all([
    db
      .select()
      .from(assistantConversations)
      .where(eq(assistantConversations.id, toUUID(job.conversationID))),
    db
      .select()
      .from(assistantMessages)
      .where(eq(assistantMessages.conversationID, toUUID(job.conversationID)))
      // A request and its answer have the same time.
      .orderBy(asc(assistantMessages.createdAt), sql`${assistantMessages.role} = 'assistant'`)
  ]);
  const answer = rows.find(({ id }) => id === toUUID(job.messageID));

  // Stopped, deleted or expired while it waited.
  if (!conversation || !answer || !isRunning(answer)) return;

  const previousRows = rows.slice(0, rows.indexOf(answer));
  const messages = previousRows.map(toMessage);
  const summarizedIndex = previousRows.map(({ summary }) => Boolean(summary)).lastIndexOf(true);
  const request = messages[messages.length - 1]!;
  const previousMessage = messages[messages.length - 2];
  const isNew = !previousMessage;
  const isRevisited =
    !isNew &&
    Date.parse(request.createdAt) - Date.parse(previousMessage.createdAt) > RENAME_AFTER_MS;

  let last: RunProgress = { text: "", steps: [], changes: [] };
  let shownAt = 0;
  let savedSteps = 0;
  let title: string | null = null;
  let entryName: string | undefined;

  const loadAuth = () => {
    return resolveUserAuthorization({
      userID,
      type: "session",
      headers: new Headers({ "x-workspace-id": workspaceID }),
      passive: true
    });
  };
  const createOnboardingRules = async (): Promise<string> => {
    try {
      if (!isAdminAuthorization(await loadAuth())) return "";

      const member = {
        workspaceID: toUUID(workspaceID),
        membershipID: toUUID(memberID),
        userID: toUUID(userID)
      };
      const onboarding = await loadOnboarding(db, member, true, PROMPTS_DURATION_MS);

      return onboarding ? formatOnboarding(onboarding) : "";
    } catch (error) {
      console.error("Failed to load the onboarding for an answer", { error });

      return "";
    }
  };
  const save = async (values: Partial<typeof assistantMessages.$inferInsert>, where = isAnswer) => {
    const [saved] = await db.update(assistantMessages).set(values).where(where).returning();

    if (saved) onMessage(memberID, toMessage(saved));

    return saved;
  };
  const nameConversation = async () => {
    const name = await generateTitle({
      ...context,
      instructions: TITLE_INSTRUCTIONS,
      messages,
      title: isNew ? undefined : conversation.title,
      entryName
    });

    if (!name) return;

    await db
      .update(assistantConversations)
      .set({ title: name })
      .where(eq(assistantConversations.id, conversation.id));
  };
  const nameSteps = async () => {
    const name = await generateTitle({
      ...context,
      instructions: STEPS_TITLE_INSTRUCTIONS,
      maxLength: MAX_STEPS_TITLE_LENGTH,
      messages,
      entryName
    });

    if (!name) return;

    title = name;

    const [saved] = await db.update(assistantMessages).set({ title }).where(isAnswer).returning();

    if (!saved) return;

    // The saved text is older than the shown one during the run.
    const shown = saved.state === "running" && { ...last, content: last.text };

    onMessage(memberID, toMessage({ ...saved, ...shown, proposal: saved.proposal }));
  };
  const stopCheck = setInterval(() => {
    db.select({ id: assistantMessages.id })
      .from(assistantMessages)
      .where(isStarted)
      .then(([running]) => {
        if (!running) stop.abort();
      })
      .catch((error: unknown) => console.error("Failed to check an assistant run", { error }));
  }, STOP_CHECK_INTERVAL_MS);

  try {
    await runAssistant({
      ...context,
      signal,
      trigger: "conversation",
      isStopped: () => stop.signal.aborted,
      loadAccess: async () => {
        return { ...(await loadConversationScope(await loadAuth())), private: false };
      },
      entryID: request.context?.entryID,
      rules: [CONVERSATION_RULES, await createOnboardingRules()].filter(Boolean).join("\n\n"),
      extraTools: { ...createCommandTool(job, memberID, onCommand), ...createPageTool(messages) },
      getMessages: async ({ readMore, run, auth: runAuth }) => {
        const entryID = request.context?.entryID;
        const loadEntry = () => loadOpenEntry({ ...runAuth, assistant: run.assistant }, entryID!);

        if (conversation.restricted) await readMore();

        let entry = entryID ? await loadEntry() : null;

        if (entryID && !entry && run.assistant.readableCollectionIDs) {
          await readMore();
          entry = await loadEntry();
        }

        entryName = entry?.name;

        if (isNew || isRevisited) {
          nameConversation().catch((error: unknown) => {
            console.error("Failed to name a conversation", { error: String(error) });
          });
        }

        const history = await shortenHistory({
          ...context,
          signal,
          history: {
            summary: previousRows[summarizedIndex]?.summary ?? null,
            messages: messages.slice(summarizedIndex + 1)
          }
        });

        return createConversationMessages(history, entry);
      },
      // Answers that stop or fail also stay in the history.
      onReadMore: () => {
        return db
          .update(assistantConversations)
          .set({ restricted: true })
          .where(eq(assistantConversations.id, conversation.id));
      },
      onProgress: (progress) => {
        last = progress;

        const { text, steps, changes } = progress;

        // Saved with each tool call, for pages that open during the run.
        if (steps.length > savedSteps) {
          if (!savedSteps) {
            nameSteps().catch((error: unknown) => {
              console.error("Failed to name the steps of an answer", { error: String(error) });
            });
          }

          savedSteps = steps.length;
          save({ content: text, steps: [...steps], changes: [...changes] }, isStarted).catch(
            (error: unknown) => console.error("Failed to save an assistant answer", { error })
          );
        } else if (Date.now() - shownAt > PROGRESS_INTERVAL_MS) {
          shownAt = Date.now();
          onMessage(memberID, toMessage({ ...answer, content: text, steps, title, changes }));
        }
      },
      reply: async ({ text, steps, changes, proposal }) => {
        // First, as a later error would replace the saved answer.
        await db
          .update(assistantConversations)
          .set({ updatedAt: new Date() })
          .where(eq(assistantConversations.id, conversation.id));
        const saved = await save(
          { content: text, steps, changes, proposal, state: "done", finishedAt: new Date() },
          isStarted
        );

        // Stopped since the last check.
        if (!saved) {
          stop.abort();
          stop.signal.throwIfAborted();
        }

        clearInterval(stopCheck);
        capture("assistant_replied", {
          userID,
          workspaceID,
          properties: { trigger: "conversation", changes: changes.length }
        });
      },
      reportFailure: async (error) => {
        const { text, steps, changes } = last;
        const isStopped = stop.signal.aborted;
        const isLimited = isLimitError(error);
        const reply = isLimited ? LIMIT_REPLY : FAILURE_REPLY;
        const failedState = isLimited ? "limited" : "failed";

        await save({
          content: isStopped ? text : reply,
          steps,
          changes,
          state: isStopped ? "stopped" : failedState,
          finishedAt: new Date()
        });
      }
    });
  } catch (error) {
    await save({ content: FAILURE_REPLY, state: "failed", finishedAt: new Date() }, isStarted);

    if (!stop.signal.aborted) throw error;
  } finally {
    clearInterval(stopCheck);
  }
};

export { answerConversation };
export type { ConversationRunContext };
