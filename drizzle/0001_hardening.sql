CREATE TABLE "rate_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "rate_events_key_idx" ON "rate_events" USING btree ("key","at");--> statement-breakpoint
CREATE UNIQUE INDEX "person_links_live_from_idx" ON "person_links" USING btree ("from_person_id","to_tree_id") WHERE "person_links"."status" in ('pending', 'approved');--> statement-breakpoint
CREATE UNIQUE INDEX "person_links_live_to_idx" ON "person_links" USING btree ("to_person_id","from_tree_id") WHERE "person_links"."status" in ('pending', 'approved');