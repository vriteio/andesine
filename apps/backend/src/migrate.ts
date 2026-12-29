import {
  collectionSchemas,
  effectiveSchemaRevisions,
  schemaVersions
} from "@andesine/server/database";
import { getResolvedSchemaDefinition, hashSchemaDefinition } from "@andesine/server/schema";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
const migrationsFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../drizzle");

if (!connectionString) {
  throw new Error("DATABASE_URL is required to run database migrations");
}

const pool = new Pool({ connectionString });
const db = drizzle({ client: pool });

/** Recomputes hashes that can include block IDs. */
const updateSchemaHashes = async (): Promise<void> => {
  const [drafts, versions, revisions] = await Promise.all([
    db
      .select({
        id: collectionSchemas.id,
        draftDocument: collectionSchemas.draftDocument,
        draftHash: collectionSchemas.draftHash
      })
      .from(collectionSchemas),
    db.select().from(schemaVersions),
    db.select().from(effectiveSchemaRevisions)
  ]);

  for (const { id, draftDocument, draftHash } of drafts) {
    const hash = draftDocument && hashSchemaDefinition(draftDocument);

    if (!hash || hash === draftHash) continue;

    // The old server still runs, so the draft can be newer.
    const isSameDraft = sql`${collectionSchemas.draftHash} is not distinct from ${draftHash}`;

    await db
      .update(collectionSchemas)
      .set({ draftHash: hash })
      .where(and(eq(collectionSchemas.id, id), isSameDraft));
  }

  for (const version of versions) {
    const hash = hashSchemaDefinition(version.definition);

    if (hash === version.hash) continue;

    await db.update(schemaVersions).set({ hash }).where(eq(schemaVersions.id, version.id));
  }

  for (const revision of revisions) {
    const hash = hashSchemaDefinition(getResolvedSchemaDefinition(revision.definition));

    if (hash === revision.hash) continue;

    await db
      .update(effectiveSchemaRevisions)
      .set({ hash })
      .where(eq(effectiveSchemaRevisions.id, revision.id));
  }
};

try {
  await migrate(db, { migrationsFolder });
  await updateSchemaHashes();
  console.log("Database migrations completed");
} finally {
  await pool.end();
}
