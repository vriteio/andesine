CREATE TYPE "public"."user_theme" AS ENUM('auto', 'light', 'dark');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "theme" "user_theme" DEFAULT 'auto' NOT NULL;