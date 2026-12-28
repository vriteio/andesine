import type { FastifyInstance } from "fastify";
import { DelayedError, type Job, Worker } from "bullmq";
import { emitAssistantRunEvent } from "#backend/events";
import { config } from "#backend/lib/config";
import {
  ASSISTANT_RUN_QUEUE_NAME,
  assistantRunQueue,
  type AssistantRunJobData,
  queueRedisConnection
} from "#backend/lib/queue";
import { Assistant } from "#backend/services/assistant";
import { createInjectFetch } from "./mcp";

const CONCURRENCY = 20;
const THREAD_CHECK_INTERVAL_MS = 2000;
const shutdown = new AbortController();

let inProcessFetch: typeof fetch | undefined;
let worker: Worker<AssistantRunJobData> | undefined;

const emitRunUpdate = (job: AssistantRunJobData, running: boolean) => {
  if (job.kind !== "comment") return;

  const { workspaceID, threadID, entryID } = job;

  emitAssistantRunEvent(workspaceID, {
    action: "assistant-run:update",
    data: { threadID, entryID, running }
  });
};
const isThreadBusy = async ({
  id,
  data,
  timestamp
}: Job<AssistantRunJobData>): Promise<boolean> => {
  if (data.kind !== "comment") return false;

  const jobs = await assistantRunQueue.getJobs(["active", "delayed", "waiting"]);

  return jobs.some((job) => {
    const isSameThread = job.data.kind === "comment" && job.data.threadID === data.threadID;

    return isSameThread && job.id !== id && job.timestamp < timestamp;
  });
};
/** Runs here, not in the worker, as tools call this API in-process. */
const startAssistantRuns = (app: FastifyInstance): void => {
  const fetch = createInjectFetch(app, config.PUBLIC_API_URL);

  inProcessFetch = fetch;

  worker = new Worker<AssistantRunJobData>(
    ASSISTANT_RUN_QUEUE_NAME,
    async (job, token) => {
      const { data } = job;

      if (await isThreadBusy(job)) {
        await job.moveToDelayed(Date.now() + THREAD_CHECK_INTERVAL_MS, token);

        throw new DelayedError();
      }

      return Assistant.runs.execute({
        job: data,
        fetch,
        signal: shutdown.signal,
        onMessage: (recipientID, message) => {
          emitAssistantRunEvent(data.workspaceID, {
            action: "assistant-message:update",
            recipientID,
            data: message
          });
        },
        onCommand: (recipientID, call) => {
          emitAssistantRunEvent(data.workspaceID, {
            action: "assistant-command:run",
            recipientID,
            data: call
          });
        }
      });
    },
    // An interrupted run doesn't restart, so it can't comment twice.
    { connection: queueRedisConnection, concurrency: CONCURRENCY, maxStalledCount: 0 }
  );
  worker.on("active", ({ data }) => emitRunUpdate(data, true));
  worker.on("completed", ({ data }) => emitRunUpdate(data, false));
  worker.on("error", (error) => {
    console.error("Assistant run worker error", { error });
  });
  worker.on("failed", (job, error) => {
    // The whole error can have the prompt.
    console.error("Assistant run failed", { runID: job?.data.runID, error: error.stack });

    if (job) emitRunUpdate(job.data, false);
  });
};
const getInProcessFetch = (): typeof fetch => {
  if (!inProcessFetch) throw new Error("The server hasn't started");

  return inProcessFetch;
};
/** Call before the server closes, as failing runs still post to their threads. */
const stopAssistantRuns = async (): Promise<void> => {
  shutdown.abort();
  await worker?.close();
};

export { getInProcessFetch, startAssistantRuns, stopAssistantRuns };
