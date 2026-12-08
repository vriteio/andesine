import { memberships, workspaces } from "@andesine/server/database";
import { PUBLISHED_CHANNEL_CODE } from "@andesine/contracts/publishing";
import { toUUID } from "@andesine/contracts/primitives";
import { type SchemaDefinition } from "@andesine/contracts/schema";
import { db } from "#backend/lib/adapters";
import { enqueueCurrentEntrySync, enqueuePublishedEntrySync } from "#backend/lib/queue";
import { config } from "#backend/lib/config";
import { resolveUserAuthorization } from "#backend/lib/auth/user-authorization";
import {
  createExampleGuide,
  type ExampleCollection,
  type ExampleEntry
} from "#backend/lib/onboarding";
import { getUserAuthorization, type SessionData } from "#backend/lib/policy";
import { Collections } from "#backend/services/collections";
import { Comments } from "#backend/services/comments";
import { Entries } from "#backend/services/entries";
import { Memberships } from "#backend/services/memberships";
import { Publishing } from "#backend/services/publishing";
import { Schema } from "#backend/services/schemas";
import { count, eq } from "drizzle-orm";

interface SeedExampleContentInput {
  workspaceID: string;
  userID: string;
}
interface SeededCollection {
  id: string;
  entries: ExampleEntry[];
}
interface SeedContext {
  auth: SessionData;
  contributorIDs: string[];
  collections: SeededCollection[];
  entryIDs: string[];
  publishingEntryIDs: string[];
}

const MIGRATION_TIMEOUT_MS = 20_000;
const MIGRATION_POLL_MS = 250;

/** Entries can't be created while the worker migrates the collection to the schema. */
const applyExampleSchema = async (
  auth: SessionData,
  collectionID: string,
  definition: SchemaDefinition
): Promise<void> => {
  const { schema } = await Schema.create({ auth, collectionID, definition });
  const { migrationID } = await Schema.Migrations.apply({
    auth,
    schemaID: schema.id,
    confirmedDataLoss: true
  });
  const deadline = Date.now() + MIGRATION_TIMEOUT_MS;

  while (migrationID) {
    const { status } = await Schema.Migrations.get({ auth, migrationID });

    const stopped = status === "failed" || Date.now() > deadline;

    if (status === "completed") return;
    if (stopped) {
      throw new Error(`Example schema migration didn't complete (${status})`);
    }

    await new Promise((resolve) => setTimeout(resolve, MIGRATION_POLL_MS));
  }
};

/** Collections show in creation order, so they're created first, in order. */
const seedCollection = async (
  context: SeedContext,
  example: ExampleCollection,
  parentID?: string
): Promise<void> => {
  const { auth, contributorIDs } = context;
  const collection = await Collections.create({ auth, name: example.name, parentID });

  if (example.publishing) {
    await Publishing.Collections.set({
      auth,
      collectionIDs: [collection.id],
      enabled: true,
      publish: false,
      contributorIDs
    });
  }

  if (example.schema) await applyExampleSchema(auth, collection.id, example.schema);

  context.collections.push({ id: collection.id, entries: example.entries });

  for (const child of example.collections ?? []) {
    await seedCollection(context, child, collection.id);
  }
};

/** New entries show first, and entries link to guide entries created before them, so all go in reverse. */
const seedEntries = async (context: SeedContext): Promise<void> => {
  for (const collection of [...context.collections].reverse()) {
    for (const exampleEntry of [...collection.entries].reverse()) {
      const { entry } = await Entries.create({
        auth: context.auth,
        collectionID: collection.id,
        mdx: exampleEntry.mdx
      });

      for (const comment of exampleEntry.comments ?? []) {
        await Comments.createThread({
          auth: context.auth,
          entryID: entry.id,
          mentionIDs: [],
          ...comment
        });
      }

      context.entryIDs.push(entry.id);

      if (exampleEntry.published) context.publishingEntryIDs.push(entry.id);
    }
  }
};

/** Adds the example content to the user's first workspace (every workspace outside production). */
const seedExampleContent = async (input: SeedExampleContentInput): Promise<boolean> => {
  const [{ value: membershipCount }] = await db
    .select({ value: count() })
    .from(memberships)
    .where(eq(memberships.userID, toUUID(input.userID)));

  const firstWorkspace = membershipCount === 1;
  const development = config.NODE_ENV !== "production";

  if (!firstWorkspace && !development) return false;

  const auth = await resolveUserAuthorization({
    userID: input.userID,
    type: "session",
    headers: new Headers({ "x-workspace-id": input.workspaceID })
  });
  const context: SeedContext = {
    auth,
    contributorIDs: [getUserAuthorization(auth)!.memberID],
    collections: [],
    entryIDs: [],
    publishingEntryIDs: []
  };
  for (const example of createExampleGuide(config.PUBLIC_API_URL)) {
    await seedCollection(context, example);
  }

  await seedEntries(context);
  // The welcome entry is created last; without a current entry, the app opens any entry.
  await Memberships.setCurrentEntry({
    auth,
    entryID: context.entryIDs[context.entryIDs.length - 1]
  });

  const { snapshot } = await Publishing.Entries.publish({
    auth,
    entries: context.publishingEntryIDs.map((entryID) => ({ entryID })),
    channel: PUBLISHED_CHANNEL_CODE,
    contributorIDs: context.contributorIDs
  });

  await db
    .update(workspaces)
    .set({ exampleCollectionID: toUUID(context.collections[0].id) })
    .where(eq(workspaces.id, toUUID(input.workspaceID)));

  await enqueueCurrentEntrySync({ workspaceID: input.workspaceID, entryIDs: context.entryIDs });
  await enqueuePublishedEntrySync({
    workspaceID: input.workspaceID,
    entryIDs: snapshot?.searchSyncEntryIDs ?? []
  });

  return true;
};

export { seedExampleContent };
