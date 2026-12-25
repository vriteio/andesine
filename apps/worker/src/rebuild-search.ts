import { assetAnalyses, assets, entries, workspaces } from "@andesine/server/database";
import {
  createCurrentEntrySyncJobs,
  createPublishedEntrySyncJobs,
  SEARCH_INDEXING_DEFAULT_JOB_OPTIONS,
  SEARCH_INDEXING_QUEUE_NAME
} from "@andesine/server/queue";
import { toEntryID, toUUID, toWorkspaceID } from "@andesine/contracts/primitives";
import { createNodeRedisClient, Queue } from "bullmq";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { createClient } from "redis";
import { config } from "./config";
import { db } from "./database";

// Operator command: queues all entries and images for indexing, e.g. after a search outage.
const target = process.argv[2];

if (!target) {
  console.error("Pass a workspace ID, or --all for every workspace");
  process.exit(1);
}

const workspaceRows = await db
  .select({ id: workspaces.id })
  .from(workspaces)
  .where(
    and(
      isNull(workspaces.deletingAt),
      target === "--all" ? undefined : eq(workspaces.id, toUUID(target))
    )
  );

if (workspaceRows.length === 0) {
  console.error("No workspace found");
  process.exit(1);
}

const redis = createClient({ url: config.QUEUE_REDIS_URL });

redis.on("error", (error) => {
  console.error("Queue Redis client error", { error });
});
await redis.connect();

const queue = new Queue(SEARCH_INDEXING_QUEUE_NAME, {
  connection: createNodeRedisClient(redis),
  defaultJobOptions: SEARCH_INDEXING_DEFAULT_JOB_OPTIONS
});

for (const { id } of workspaceRows) {
  // Includes entries in the trash, as their jobs remove what search still has of them.
  const entryRows = await db
    .select({ id: entries.id })
    .from(entries)
    .where(eq(entries.workspaceID, id));
  const input = {
    workspaceID: toWorkspaceID(id),
    entryIDs: entryRows.map((entry) => toEntryID(entry.id))
  };
  const jobs = [...createCurrentEntrySyncJobs(input), ...createPublishedEntrySyncJobs(input)];

  // Jobs without a priority, like edits and uploads, run first.
  await queue.addBulk(jobs.map((job) => ({ ...job, opts: { ...job.opts, priority: 1 } })));
  // The worker's asset maintenance indexes images without this marker again.
  await db
    .update(assetAnalyses)
    .set({ indexedAt: null })
    .where(
      inArray(
        assetAnalyses.assetID,
        db.select({ id: assets.id }).from(assets).where(eq(assets.workspaceID, id))
      )
    );
  console.log(`Queued ${input.entryIDs.length} entries of ${input.workspaceID}`);
}

process.exit(0);
