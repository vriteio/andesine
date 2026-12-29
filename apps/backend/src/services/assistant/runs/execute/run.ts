import { type AndesineClient, createClient } from "@andesine/sdk";
import { type AssistantChange } from "@andesine/contracts/entities";
import { type CommentProposalData, memberships } from "@andesine/server/database";
import { toMembershipID, toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { isStepCount, type ModelMessage, streamText, type ToolSet } from "ai";
import { and, eq } from "drizzle-orm";
import { db } from "#backend/lib/adapters";
import { capture } from "#backend/lib/analytics";
import {
  type ActiveRun,
  assistantModel,
  assistantModelOptions,
  captureGeneration,
  closeRun,
  connectAssistantTools,
  createInstructions,
  describeCall,
  type Generation,
  openRun
} from "#backend/lib/assistant";
import {
  AI_CREDIT_COSTS,
  assertAICreditLimit,
  assertSpendingLimit,
  getSpending
} from "#backend/lib/billing";
import { config } from "#backend/lib/config";
import { type AssistantAuthorization, type SessionData } from "#backend/lib/policy";
import { Auth } from "#backend/services/auth";
import { Billing } from "#backend/services/billing";
import { loadNotes } from "../../load-notes";
import { checkAnswer } from "./check-answer";
import { saveNotes } from "./save-notes";

interface RunContext {
  runID: string;
  sessionID: string;
  workspaceID: string;
  userID: string;
  fetch: typeof fetch;
  signal: AbortSignal;
}
interface RunAccess extends Omit<AssistantAuthorization, "memberID" | "runID" | "proposal"> {
  canReadMore: boolean;
}
interface RunProgress {
  text: string;
  steps: string[];
  changes: AssistantChange[];
}
interface RunAnswer extends RunProgress {
  proposal?: CommentProposalData;
}
interface ActiveRunContext {
  client: AndesineClient;
  auth: SessionData;
  run: ActiveRun;
  readMore(): Promise<void>;
}
interface RunInput extends RunContext {
  trigger: Extract<Generation["trigger"], "mention" | "follow_up" | "conversation" | "notes">;
  loadAccess(): Promise<RunAccess>;
  entryID?: string;
  threadID?: string;
  rules: string;
  extraTools?: ToolSet;
  getMessages(context: ActiveRunContext): Promise<ModelMessage[]>;
  onReadMore?(): Promise<unknown>;
  onWrite?(): void;
  onProgress?(progress: RunProgress): void;
  isStopped(): boolean;
  reply(answer: RunAnswer, context: ActiveRunContext): Promise<void>;
  reportFailure(error: unknown, client: AndesineClient): Promise<void>;
}

const MAX_STEPS = 25;
const RUN_TIMEOUT_MS = 5 * 60 * 1000;
/** The model can end its reasoning with this tag, also with an invisible space in it. */
const REASONING_END = /<\u200B?\/think>/;

const loadAssistantMemberID = async (workspaceUUID: string): Promise<string> => {
  const [assistant] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.workspaceID, workspaceUUID), eq(memberships.kind, "assistant")));

  if (!assistant) throw new Error("The workspace has no assistant membership");

  return toMembershipID(assistant.id);
};
const assertRunLimits = async (auth: SessionData): Promise<void> => {
  if (!config.BILLING_ENABLED) return;

  const { workspaceID, subscriptionPlan: plan } = auth;
  const usage = await Billing.Metering.getUsageTotals({ workspaceID, plan });

  assertAICreditLimit({ usage, plan }, AI_CREDIT_COSTS.assistantRun);
  await assertSpendingLimit({ usage, plan });
};
const chargeRun = async ({ workspaceID, subscriptionPlan }: SessionData): Promise<void> => {
  if (!config.BILLING_ENABLED) return;

  try {
    await Billing.Metering.recordUsage({
      workspaceID,
      apiCalls: 0,
      mcpCalls: 0,
      aiCredits: AI_CREDIT_COSTS.assistantRun
    });

    const usage = await Billing.Metering.getUsageTotals({ workspaceID, plan: subscriptionPlan });
    const spending = await getSpending({ usage, plan: subscriptionPlan });

    if (!spending) return;

    await Billing.Spending.sendAlerts({
      workspaceID,
      estimatedSpend: spending.estimated,
      spendingLimit: spending.limit,
      currency: spending.prices.currency
    });
  } catch (error) {
    console.error("Failed to charge an assistant run", { error, workspaceID });
  }
};
const isLimitError = (error: unknown): boolean => {
  return error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS";
};
/** A failed run is free. */
const runAssistant = async (input: RunInput): Promise<void> => {
  const { runID, sessionID, workspaceID, userID, trigger, threadID } = input;
  const startedAt = Date.now();
  const stats = { steps: 0, inputTokens: 0, outputTokens: 0, tools: [] as string[] };
  const [memberID, { canReadMore, ...access }] = await Promise.all([
    loadAssistantMemberID(toUUID(workspaceID)),
    input.loadAccess()
  ]);
  const run: ActiveRun = {
    workspaceID,
    userID,
    assistant: { memberID, runID, ...access }
  };
  const refreshAccess = async () => {
    const { readableCollectionIDs } = await input.loadAccess();

    if (run.assistant.readableCollectionIDs) {
      run.assistant = { ...run.assistant, readableCollectionIDs };
    }
  };
  // One way, as the other readers can't get what the run reads from now on.
  const readMore = async () => {
    await input.onReadMore?.();
    run.assistant = {
      ...run.assistant,
      private: run.assistant.entryID !== undefined,
      entryOnly: false,
      canSaveNotes: false,
      readableCollectionIDs: undefined
    };
  };
  const token = openRun(run);
  const client = createClient({
    baseURL: config.PUBLIC_API_URL,
    fetch: input.fetch,
    apiKey: token
  });
  const generation: Generation = {
    userID,
    workspaceID,
    traceID: runID,
    sessionID,
    model: assistantModel.modelId,
    trigger
  };

  let closeTools: (() => Promise<void>) | undefined;
  let failed = false;
  let stopped = false;
  let isCut = false;

  try {
    const auth = await Auth.getSessionData({
      headers: new Headers({ Authorization: `Bearer ${token}` })
    });
    const context: ActiveRunContext = { auth, client, run, readMore };

    await assertRunLimits(auth);

    const [notes, connected] = await Promise.all([
      loadNotes({ auth, entryIDs: input.entryID ? [input.entryID] : [], listOthers: true }),
      connectAssistantTools({
        client,
        workspaceID,
        identity: { type: "session", user: { id: userID, name: "", email: "" } },
        threadID,
        extraTools: input.extraTools,
        canReadMore,
        getAccess: () => run.assistant,
        readMore,
        refreshAccess,
        onWrite: input.onWrite
      })
    ]);

    closeTools = connected.close;

    // Before the instructions, as it can remove the right to save notes.
    const messages = await input.getMessages(context);
    const calls: string[] = [];
    const progress: RunProgress = { text: "", steps: [], changes: connected.changes };
    const { stream } = streamText({
      model: assistantModel,
      providerOptions: assistantModelOptions,
      instructions: createInstructions({
        rules: input.rules,
        guide: connected.guide,
        workspaceURL: `${config.PUBLIC_APP_URL}/${workspaceID}`,
        notes,
        canSaveNotes: run.assistant.canSaveNotes
      }),
      messages,
      tools: connected.tools,
      stopWhen: isStepCount(MAX_STEPS),
      include: { requestBody: true },
      prepareStep: ({ stepNumber }) => ({
        activeTools: connected.getActiveTools(),
        ...(stepNumber === MAX_STEPS - 1 && { toolChoice: "none" })
      }),
      abortSignal: AbortSignal.any([input.signal, AbortSignal.timeout(RUN_TIMEOUT_MS)]),
      onStepEnd: (step) => {
        const { usage, performance, toolCalls } = step;

        stats.steps += 1;
        stats.inputTokens += usage.inputTokens ?? 0;
        stats.outputTokens += usage.outputTokens ?? 0;
        stats.tools.push(...toolCalls.map(({ toolName }) => toolName));
        captureGeneration(generation, { step, latency: performance.responseTimeMs / 1000 });
      },
      onStepError: () => captureGeneration(generation, { isError: true }),
      // The default logs the whole error, which has the prompt.
      onError: () => undefined
    });

    for await (const part of stream) {
      if (part.type === "error") throw part.error;
      if (part.type === "abort") {
        input.signal.throwIfAborted();

        throw new Error("The run took too long");
      }

      if (part.type === "start-step") progress.text = "";
      if (part.type === "finish-step") isCut = part.finishReason === "length";
      if (part.type === "text-delta") {
        progress.text = (progress.text + part.text).split(REASONING_END).pop()!;
      }

      if (part.type === "tool-call") {
        progress.steps.push(connected.describeStep(part.toolName, part.input));
      }

      if (part.type === "tool-result") {
        calls.push(describeCall(part.toolName, part.input, part.output));
      }

      input.onProgress?.(progress);
    }

    const { proposed } = connected;
    const text = await checkAnswer({
      generation,
      messages,
      calls,
      answer: progress.text.trim(),
      isCut,
      signal: input.signal
    });

    if (!text) throw new Error("The assistant gave no answer");

    await input.reply(
      {
        ...progress,
        text,
        ...(proposed.length && {
          proposal: { state: "open" as const, error: null, changes: proposed }
        })
      },
      context
    );

    if (proposed.length) {
      capture("assistant_proposal_created", {
        userID,
        workspaceID,
        properties: { trigger, tools: proposed.map(({ tool }) => tool).join(",") }
      });
    }

    await chargeRun(auth);

    if (run.assistant.canSaveNotes) {
      const entryIDs = [input.entryID ?? [], connected.changes.map(({ id }) => id)].flat();

      // A server restart drops it.
      void saveNotes({
        run,
        sessionID,
        entryIDs: [...new Set(entryIDs)].filter((id) => id.startsWith("ent_")),
        messages,
        calls,
        answer: text,
        fetch: input.fetch,
        signal: input.signal,
        refreshAccess
      }).catch((error: unknown) => {
        console.error("Failed to save notes", { runID, error: String(error) });
      });
    }
  } catch (error) {
    const reason = isLimitError(error) ? "limited" : "failed";

    stopped = input.isStopped();
    failed = !stopped;

    if (stopped) {
      capture("assistant_stopped", { userID, workspaceID, properties: { trigger } });
    } else {
      capture("assistant_failed", {
        userID,
        workspaceID,
        properties: { trigger, reason: input.signal.aborted ? "interrupted" : reason }
      });
    }

    await input.reportFailure(error, client).catch((reportError) => {
      console.error("Failed to report a failed assistant run", { runID, error: reportError });
    });
    throw error;
  } finally {
    closeRun(token);
    await closeTools?.();
    console.log("Assistant run", {
      runID,
      workspaceID,
      trigger,
      model: assistantModel.modelId,
      failed,
      stopped,
      private: run.assistant.private,
      durationMs: Date.now() - startedAt,
      ...stats
    });
  }
};

export { isLimitError, runAssistant };
export type { RunContext, RunProgress };
