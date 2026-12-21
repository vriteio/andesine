CREATE INDEX "collections_deleted_idx" ON "collections" USING btree ("deleted_at") WHERE "collections"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX "entries_deleted_idx" ON "entries" USING btree ("deleted_at") WHERE "entries"."deleted_at" is not null;--> statement-breakpoint
-- Ranks match HIDDEN_COLLECTION_RANKS in apps/backend/src/lib/content/hidden.ts.
INSERT INTO "collections" ("workspace_id", "parent_id", "name", "rank")
SELECT "root"."workspace_id", "root"."id", "builtIn"."name", "builtIn"."rank"
FROM "collections" AS "root"
CROSS JOIN (
  VALUES ('.Agent', '0|000001:'), ('.Templates', '0|000002:'), ('.Trash', '0|000003:')
) AS "builtIn" ("name", "rank")
WHERE "root"."parent_id" IS NULL AND "root"."deleted_at" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "collections" AS "existing"
    WHERE "existing"."parent_id" = "root"."id" AND "existing"."name" = "builtIn"."name"
  );
