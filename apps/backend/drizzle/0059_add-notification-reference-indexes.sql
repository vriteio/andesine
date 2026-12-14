CREATE INDEX "notifications_entry_id_idx" ON "notifications" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "notifications_actor_id_idx" ON "notifications" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "notifications_visitor_id_idx" ON "notifications" USING btree ("visitor_id");