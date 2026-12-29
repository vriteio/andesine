import { type AssistantCommand } from "@andesine/contracts/entities";
import {
  SEARCH_INDEXING_DEFAULT_JOB_OPTIONS,
  SEARCH_INDEXING_QUEUE_NAME
} from "@andesine/server/queue";
import { config } from "#backend/lib/config";
import { type Job, Queue, createNodeRedisClient } from "bullmq";
import { createClient } from "redis";

interface RunJobData {
  runID: string;
  workspaceID: string;
  userID: string;
}
interface CommentRunJobData extends RunJobData {
  kind: "comment";
  commentID: string;
  entryID: string;
  threadID: string;
}
interface ConversationRunJobData extends RunJobData {
  kind: "conversation";
  memberID: string;
  conversationID: string;
  messageID: string;
  clientID: string;
  commands: AssistantCommand[];
}

type AssistantRunJobData = CommentRunJobData | ConversationRunJobData;

const ASSISTANT_RUN_QUEUE_NAME = "assistant-runs";
const queueRedisClient = createClient({ url: config.QUEUE_REDIS_URL });

queueRedisClient.on("error", (error) => {
  console.error("Background job Redis client error", { error });
});
// BullMQ can't recover when its first connection attempt fails, e.g. before Redis starts.
await queueRedisClient.connect();

const queueRedisConnection = createNodeRedisClient(queueRedisClient);
const searchIndexingQueue = new Queue(SEARCH_INDEXING_QUEUE_NAME, {
  connection: queueRedisConnection,
  defaultJobOptions: SEARCH_INDEXING_DEFAULT_JOB_OPTIONS,
  skipWaitingForReady: true
});
const assistantRunQueue = new Queue<AssistantRunJobData>(ASSISTANT_RUN_QUEUE_NAME, {
  connection: queueRedisConnection,
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: { age: 24 * 60 * 60 },
    removeOnFail: { age: 7 * 24 * 60 * 60 }
  },
  skipWaitingForReady: true
});
const getThreadRunJobs = async (threadID: string): Promise<Array<Job<AssistantRunJobData>>> => {
  const jobs = await assistantRunQueue.getJobs(["active", "delayed", "waiting"]);

  return jobs.filter(({ data }) => data.kind === "comment" && data.threadID === threadID);
};
const closeQueues = async (): Promise<void> => {
  await Promise.all([searchIndexingQueue.close(), assistantRunQueue.close()]);

  if (queueRedisClient.isOpen) {
    await queueRedisConnection.quit();
  }
};

searchIndexingQueue.on("error", (error) => {
  console.error("Search indexing queue error", { error });
});
assistantRunQueue.on("error", (error) => {
  console.error("Assistant run queue error", { error });
});

export {
  ASSISTANT_RUN_QUEUE_NAME,
  assistantRunQueue,
  closeQueues,
  getThreadRunJobs,
  queueRedisConnection,
  searchIndexingQueue
};
export type { AssistantRunJobData, CommentRunJobData, ConversationRunJobData };
