import { type SchemaDefinition } from "@andesine/contracts/schema";
import { type SessionData } from "#backend/lib/policy";
import { Collections } from "#backend/services/collections";
import { Comments } from "#backend/services/comments";
import { Entries } from "#backend/services/entries";
import { Publishing } from "#backend/services/publishing";
import { Schema } from "#backend/services/schemas";
import { type AgentNote, type ExampleCollection, type ExampleEntry } from "#backend/lib/onboarding";

interface SeededCollection {
  id: string;
  entries: ExampleEntry[];
}
interface SeedContext {
  auth: SessionData;
  contributorIDs: string[];
  collections: SeededCollection[];
  entryIDs: string[];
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
          ...comment
        });
      }

      context.entryIDs.push(entry.id);
    }
  }
};

const seedAgentNotes = async (context: SeedContext, notes: AgentNote[]): Promise<void> => {
  for (const { path, mdx } of notes) {
    const { entry } = await Entries.create({ auth: context.auth, path, mdx });

    context.entryIDs.push(entry.id);
  }
};
const seedBuiltInEntries = async (
  context: SeedContext,
  collectionPath: string,
  examples: ExampleEntry[]
): Promise<void> => {
  for (const example of [...examples].reverse()) {
    const { entry } = await Entries.create({
      auth: context.auth,
      collectionPath,
      mdx: example.mdx
    });

    context.entryIDs.push(entry.id);
  }
};

export { seedAgentNotes, seedBuiltInEntries, seedCollection, seedEntries };
export type { SeedContext };
