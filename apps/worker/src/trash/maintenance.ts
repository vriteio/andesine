import { collections, entries, isForeignKeyViolation } from "@andesine/server/database";
import { and, asc, eq, gt, isNotNull, lt } from "drizzle-orm";
import { db } from "../database";

const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 200;

const purgeTable = async (table: typeof entries | typeof collections, cutoff: Date) => {
  let lastID: string | undefined;
  let rows: Array<{ id: string }>;

  do {
    rows = await db
      .select({ id: table.id })
      .from(table)
      .where(
        and(
          isNotNull(table.deletedAt),
          lt(table.deletedAt, cutoff),
          lastID ? gt(table.id, lastID) : undefined
        )
      )
      .orderBy(asc(table.id))
      .limit(BATCH_SIZE);

    for (const { id } of rows) {
      // An item in a published version stays until a publish or the snapshot's expiry frees it.
      await db
        .delete(table)
        // Checked again, so an item restored since the select stays.
        .where(and(eq(table.id, id), isNotNull(table.deletedAt), lt(table.deletedAt, cutoff)))
        .catch((error: unknown) => {
          if (!isForeignKeyViolation(error)) throw error;
        });
    }

    lastID = rows[rows.length - 1]?.id;
  } while (rows.length === BATCH_SIZE);
};
/** Removes items that have been in the trash for 30 days; a collection takes its subtree along. */
const purgeTrash = async (): Promise<void> => {
  const cutoff = new Date(Date.now() - TRASH_RETENTION_MS);

  // Entries first, so a collection's other entries go even when one of them is still published.
  await purgeTable(entries, cutoff);
  await purgeTable(collections, cutoff);
};

export { purgeTrash };
