import { generateText } from "ai";
import {
  ANSWER_CHECK_INSTRUCTIONS,
  assistantModel,
  assistantModelOptions,
  captureGeneration,
  createAnswerCheckPrompt,
  FINISHED_ANSWER,
  type FinishedRun,
  type Generation
} from "#backend/lib/assistant";

interface CheckAnswerInput extends FinishedRun {
  generation: Generation;
  isCut: boolean;
  signal: AbortSignal;
}

const MAX_UNCHECKED_LENGTH = 2000;
const TIMEOUT_MS = 60_000;

const requestCheck = async ({
  generation,
  isCut,
  signal,
  ...run
}: CheckAnswerInput): Promise<string | null> => {
  const startedAt = Date.now();
  const step = await generateText({
    model: assistantModel,
    providerOptions: assistantModelOptions,
    instructions: ANSWER_CHECK_INSTRUCTIONS,
    prompt: createAnswerCheckPrompt(run, isCut),
    include: { requestBody: true },
    abortSignal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])
  });
  const checked = step.text.trim();
  const isFinished = checked === FINISHED_ANSWER;
  const isUnusable = !checked || step.finishReason === "length" || (isFinished && isCut);

  captureGeneration(
    { ...generation, trigger: "answer_check" },
    { step, latency: (Date.now() - startedAt) / 1000 }
  );

  if (isUnusable) return null;

  return isFinished ? run.answer : checked;
};
/** Models sometimes answer with their reasoning; this writes the real answer from it. */
const checkAnswer = async (input: CheckAnswerInput): Promise<string> => {
  const { answer, isCut, signal } = input;

  let checked: string | null = null;

  if (!isCut && answer.length <= MAX_UNCHECKED_LENGTH) return answer;

  try {
    checked = await requestCheck(input);
  } catch (error) {
    signal.throwIfAborted();
    // The whole error can have the prompt.
    console.error("Failed to check an assistant answer", { error: String(error) });
  }

  if (checked) return checked;
  if (isCut) throw new Error("The assistant gave no usable answer");

  return answer;
};

export { checkAnswer };
