import { assistantMessages } from "@andesine/server/database";
import { toUUID } from "@andesine/contracts/primitives";
import { generateText } from "ai";
import { eq } from "drizzle-orm";
import { db } from "#backend/lib/adapters";
import {
  assistantModel,
  assistantModelOptions,
  captureGeneration,
  type ConversationHistory,
  createSummaryPrompt,
  isHistoryTooLong,
  splitMessages,
  SUMMARY_INSTRUCTIONS
} from "#backend/lib/assistant";
import { type RunContext } from "./run";

interface ShortenHistoryInput extends Omit<RunContext, "fetch"> {
  history: ConversationHistory;
}

const TIMEOUT_MS = 60_000;

const shortenHistory = async ({
  runID,
  sessionID,
  workspaceID,
  userID,
  signal,
  history
}: ShortenHistoryInput): Promise<ConversationHistory> => {
  if (!isHistoryTooLong(history)) return history;

  const startedAt = Date.now();
  const { older, recent } = splitMessages(history.messages);
  const lastSummarized = older[older.length - 1];

  if (!lastSummarized) return history;

  try {
    const step = await generateText({
      model: assistantModel,
      providerOptions: assistantModelOptions,
      instructions: SUMMARY_INSTRUCTIONS,
      prompt: createSummaryPrompt({ ...history, messages: older }),
      include: { requestBody: true },
      abortSignal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])
    });
    const summary = step.text.trim();

    captureGeneration(
      {
        userID,
        workspaceID,
        traceID: runID,
        sessionID,
        model: assistantModel.modelId,
        trigger: "summary"
      },
      { step, latency: (Date.now() - startedAt) / 1000 }
    );

    if (!summary) throw new Error("The summary is empty");

    // Stored with the message, so a rewind removes it too.
    await db
      .update(assistantMessages)
      .set({ summary })
      .where(eq(assistantMessages.id, toUUID(lastSummarized.id)));

    return { summary, messages: recent };
  } catch (error) {
    signal.throwIfAborted();
    // The whole error has the prompt.
    console.error("Failed to summarize a conversation", { runID, error: String(error) });

    return { ...history, messages: recent };
  }
};

export { shortenHistory };
