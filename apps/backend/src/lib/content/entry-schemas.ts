import {
  contents,
  effectiveSchemaRevisions,
  entries,
  schemaMigrationCollections,
  schemaMigrationEntries,
  schemaMigrations,
  type DatabaseTransaction as Database
} from "@andesine/server/database";
import { type EffectiveSchemaChangePlan } from "@andesine/server/schema";
import { getWebhookActor } from "@andesine/server/webhooks/recording";
import { and, eq, inArray, or } from "drizzle-orm";

interface AlignEntrySchemasInput {
  database: Database;
  workspaceID: string;
  entryIDs: string[];
  initiatedBy: string | null;
}
interface EntrySchemaRow {
  entryID: string;
  collectionID: string | null;
  hash: string | null;
  revisionID: string | null;
}
interface SchemaRevision {
  id: string;
  collectionID: string;
  hash: string;
  active: boolean;
}

const loadRevisions = async (
  database: Database,
  workspaceID: string,
  rows: EntrySchemaRow[]
): Promise<SchemaRevision[]> => {
  const collectionIDs = [...new Set(rows.flatMap(({ collectionID }) => collectionID ?? []))];
  const revisionIDs = [...new Set(rows.flatMap(({ revisionID }) => revisionID ?? []))];
  const conditions = [
    collectionIDs.length
      ? and(
          inArray(effectiveSchemaRevisions.collectionID, collectionIDs),
          eq(effectiveSchemaRevisions.active, true)
        )
      : undefined,
    revisionIDs.length ? inArray(effectiveSchemaRevisions.id, revisionIDs) : undefined
  ].filter(Boolean);

  if (!conditions.length) return [];

  return database
    .select({
      id: effectiveSchemaRevisions.id,
      collectionID: effectiveSchemaRevisions.collectionID,
      hash: effectiveSchemaRevisions.hash,
      active: effectiveSchemaRevisions.active
    })
    .from(effectiveSchemaRevisions)
    .where(and(eq(effectiveSchemaRevisions.workspaceID, workspaceID), or(...conditions)));
};
/** Moves entries onto their collection's active schema, as an entry move does. */
const alignEntrySchemas = async (
  input: AlignEntrySchemasInput
): Promise<EffectiveSchemaChangePlan> => {
  const { database, workspaceID } = input;
  const none = { affectedCollectionIDs: [], migrationID: null, totalEntries: 0 };

  if (!input.entryIDs.length) return none;

  const rows = await database
    .select({
      entryID: entries.id,
      collectionID: entries.collectionID,
      hash: contents.hash,
      revisionID: contents.schemaRevisionID
    })
    .from(entries)
    .leftJoin(contents, eq(contents.entryID, entries.id))
    .where(and(eq(entries.workspaceID, workspaceID), inArray(entries.id, input.entryIDs)));
  const revisions = await loadRevisions(database, workspaceID, rows);
  const activeByCollectionID = new Map(
    revisions.filter(({ active }) => active).map((revision) => [revision.collectionID, revision])
  );
  const hashByRevisionID = new Map(revisions.map(({ id, hash }) => [id, hash]));
  const retargeted: Array<{ entryID: string; revisionID: string | null }> = [];
  const migrating: Array<{ row: EntrySchemaRow; target: SchemaRevision }> = [];

  for (const row of rows) {
    const target = row.collectionID ? activeByCollectionID.get(row.collectionID) : undefined;
    const sameContent = Boolean(
      target && row.revisionID && hashByRevisionID.get(row.revisionID) === target.hash
    );

    if (row.revisionID === (target?.id ?? null)) continue;

    if (!target || sameContent) {
      retargeted.push({ entryID: row.entryID, revisionID: target?.id ?? null });
    } else {
      migrating.push({ row, target });
    }
  }

  // One update per revision, not per entry.
  for (const revisionID of new Set(retargeted.map((item) => item.revisionID))) {
    const entryIDs = retargeted.flatMap((item) => {
      return item.revisionID === revisionID ? [item.entryID] : [];
    });

    await database
      .update(contents)
      .set({ schemaRevisionID: revisionID, updatedAt: new Date() })
      .where(inArray(contents.entryID, entryIDs));
  }

  if (!migrating.length) return none;

  const targets = new Map(migrating.map(({ target }) => [target.collectionID, target]));
  const [migration] = await database
    .insert(schemaMigrations)
    .values({
      workspaceID,
      status: "queued",
      initiatedBy: input.initiatedBy,
      webhookActor: getWebhookActor(),
      totalEntries: migrating.length
    })
    .returning();

  await database.insert(schemaMigrationCollections).values(
    [...targets.values()].map((target) => {
      return {
        workspaceID,
        migrationID: migration.id,
        collectionID: target.collectionID,
        sourceRevisionID: target.id,
        targetRevisionID: target.id
      };
    })
  );
  await database.insert(schemaMigrationEntries).values(
    migrating.map(({ row, target }) => {
      return {
        workspaceID,
        migrationID: migration.id,
        entryID: row.entryID,
        sourceRevisionID: row.revisionID,
        targetRevisionID: target.id,
        sourceHash: row.hash
      };
    })
  );

  return {
    affectedCollectionIDs: [...targets.keys()],
    migrationID: migration.id,
    totalEntries: migrating.length
  };
};

export { alignEntrySchemas };
