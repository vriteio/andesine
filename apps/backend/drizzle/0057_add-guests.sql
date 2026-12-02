CREATE TYPE "public"."membership_kind" AS ENUM('member', 'guest');--> statement-breakpoint
CREATE TYPE "public"."guest_reactivation" AS ENUM('automatic', 'approval');--> statement-breakpoint
CREATE TABLE "collection_invitation_roles" (
	"workspace_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"invitation_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_invitation_roles_collection_id_invitation_id_pk" PRIMARY KEY("collection_id","invitation_id")
);
--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "kind" "membership_kind" DEFAULT 'member' NOT NULL;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "kind" "membership_kind" DEFAULT 'member' NOT NULL;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "last_active_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "deactivated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "deactivated_manually" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "access_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_periods" ADD COLUMN "guest_seats" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "deactivate_inactive_guests" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "guest_reactivation" "guest_reactivation" DEFAULT 'automatic' NOT NULL;--> statement-breakpoint
ALTER TABLE "collection_invitation_roles" ADD CONSTRAINT "collection_invitation_roles_workspace_collection_fk" FOREIGN KEY ("workspace_id","collection_id") REFERENCES "public"."collections"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_invitation_roles" ADD CONSTRAINT "collection_invitation_roles_workspace_invitation_fk" FOREIGN KEY ("workspace_id","invitation_id") REFERENCES "public"."invitations"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_invitation_roles" ADD CONSTRAINT "collection_invitation_roles_workspace_role_fk" FOREIGN KEY ("workspace_id","role_id") REFERENCES "public"."roles"("workspace_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collection_invitation_roles_invitation_id_idx" ON "collection_invitation_roles" USING btree ("invitation_id");--> statement-breakpoint
CREATE INDEX "collection_invitation_roles_role_id_idx" ON "collection_invitation_roles" USING btree ("role_id");