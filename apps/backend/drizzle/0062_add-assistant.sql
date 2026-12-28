-- A new type instead of ADD VALUE, as the backfill can't use a value added in its own transaction.
ALTER TYPE "public"."membership_kind" RENAME TO "membership_kind_old";--> statement-breakpoint
CREATE TYPE "public"."membership_kind" AS ENUM('member', 'guest', 'assistant');--> statement-breakpoint
ALTER TABLE "memberships" ALTER COLUMN "kind" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "memberships" ALTER COLUMN "kind" SET DATA TYPE "public"."membership_kind" USING "kind"::text::"public"."membership_kind";--> statement-breakpoint
ALTER TABLE "memberships" ALTER COLUMN "kind" SET DEFAULT 'member';--> statement-breakpoint
ALTER TABLE "invitations" ALTER COLUMN "kind" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "invitations" ALTER COLUMN "kind" SET DATA TYPE "public"."membership_kind" USING "kind"::text::"public"."membership_kind";--> statement-breakpoint
ALTER TABLE "invitations" ALTER COLUMN "kind" SET DEFAULT 'member';--> statement-breakpoint
DROP TYPE "public"."membership_kind_old";--> statement-breakpoint
CREATE TABLE "assistant_prompts" (
	"membership_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"shown_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"dismissed_at" timestamp with time zone,
	CONSTRAINT "assistant_prompts_membership_id_kind_pk" PRIMARY KEY("membership_id","kind")
);
--> statement-breakpoint
CREATE TABLE "assistant_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"title" text NOT NULL,
	"restricted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"role" text NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"context" jsonb,
	"state" text NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"changes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"proposal" jsonb,
	"title" text,
	"summary" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "assistant_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "comments" ADD COLUMN "on_behalf_of_id" uuid;--> statement-breakpoint
ALTER TABLE "comments" ADD COLUMN "visible_to_id" uuid;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_on_behalf_of_fk" FOREIGN KEY ("on_behalf_of_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_visible_to_fk" FOREIGN KEY ("visible_to_id") REFERENCES "public"."memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD COLUMN "proposal" jsonb;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "template" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "template_applied_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assistant_prompts" ADD CONSTRAINT "assistant_prompts_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_conversations" ADD CONSTRAINT "assistant_conversations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_conversations" ADD CONSTRAINT "assistant_conversations_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD CONSTRAINT "assistant_messages_conversation_id_assistant_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."assistant_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_conversations_membership_idx" ON "assistant_conversations" USING btree ("membership_id","updated_at");--> statement-breakpoint
CREATE INDEX "assistant_conversations_workspace_id_idx" ON "assistant_conversations" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "assistant_conversations_updated_at_idx" ON "assistant_conversations" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "assistant_messages_conversation_idx" ON "assistant_messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
INSERT INTO "users" ("id", "name", "email") VALUES ('5e6b1b0e-3f0a-4c57-9d3e-a7de00000001', 'Ande', 'ande@andesine.invalid');--> statement-breakpoint
INSERT INTO "memberships" ("workspace_id", "user_id", "role_id", "kind")
SELECT "workspace_id", '5e6b1b0e-3f0a-4c57-9d3e-a7de00000001', "id", 'assistant' FROM "roles" WHERE "base_role" = 'viewer';--> statement-breakpoint
-- Moves the seeded /.Agent/Workspace note into a collection with the same name.
WITH "notes" AS (
  SELECT "entries"."id" AS "entry_id", "agent"."workspace_id", "agent"."id" AS "agent_id"
  FROM "entries"
  INNER JOIN "collections" AS "agent" ON "agent"."id" = "entries"."collection_id"
  INNER JOIN "collections" AS "root" ON "root"."id" = "agent"."parent_id"
  WHERE "entries"."name" = 'Workspace' AND "entries"."deleted_at" IS NULL
    AND "agent"."name" = '.Agent' AND "agent"."deleted_at" IS NULL
    AND "root"."parent_id" IS NULL
), "groups" AS (
  INSERT INTO "collections" ("workspace_id", "parent_id", "name", "rank")
  SELECT "workspace_id", "agent_id", 'Workspace', '0|000001:' FROM "notes"
  RETURNING "id", "parent_id"
)
UPDATE "entries" SET "collection_id" = "groups"."id"
FROM "notes" INNER JOIN "groups" ON "groups"."parent_id" = "notes"."agent_id"
WHERE "entries"."id" = "notes"."entry_id";
