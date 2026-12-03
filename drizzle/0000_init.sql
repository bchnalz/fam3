CREATE TYPE "public"."date_qualifier" AS ENUM('exact', 'year', 'about', 'before', 'after', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."link_status" AS ENUM('pending', 'approved', 'rejected', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."parent_kind" AS ENUM('biological', 'adopted', 'step', 'foster');--> statement-breakpoint
CREATE TYPE "public"."tree_role" AS ENUM('owner', 'editor', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."sex" AS ENUM('L', 'P', 'U');--> statement-breakpoint
CREATE TYPE "public"."union_status" AS ENUM('married', 'divorced', 'widowed');--> statement-breakpoint
CREATE TABLE "change_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"tree_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parent_child" (
	"tree_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"parent_id" uuid NOT NULL,
	"kind" "parent_kind" DEFAULT 'biological' NOT NULL,
	CONSTRAINT "parent_child_child_id_parent_id_pk" PRIMARY KEY("child_id","parent_id"),
	CONSTRAINT "parent_child_distinct" CHECK ("parent_child"."child_id" <> "parent_child"."parent_id")
);
--> statement-breakpoint
CREATE TABLE "person_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from_tree_id" uuid NOT NULL,
	"from_person_id" uuid NOT NULL,
	"to_tree_id" uuid NOT NULL,
	"to_person_id" uuid NOT NULL,
	"status" "link_status" DEFAULT 'pending' NOT NULL,
	"score" integer,
	"requested_by" text NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "person_links_distinct_trees" CHECK ("person_links"."from_tree_id" <> "person_links"."to_tree_id")
);
--> statement-breakpoint
CREATE TABLE "persons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tree_id" uuid NOT NULL,
	"title" text,
	"given_name" text NOT NULL,
	"surname" text,
	"nickname" text,
	"sex" "sex" DEFAULT 'U' NOT NULL,
	"birth_year" smallint,
	"birth_qualifier" date_qualifier DEFAULT 'year' NOT NULL,
	"birth_place" text,
	"is_deceased" boolean DEFAULT false NOT NULL,
	"death_year" smallint,
	"burial_place" text,
	"domicile" text,
	"photo_url" text,
	"notes" text,
	"claimed_by_user_id" text,
	"created_by" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "persons_birth_year_range" CHECK ("persons"."birth_year" is null or "persons"."birth_year" between 1000 and 2200),
	CONSTRAINT "persons_death_after_birth" CHECK ("persons"."death_year" is null or "persons"."birth_year" is null or "persons"."death_year" >= "persons"."birth_year")
);
--> statement-breakpoint
CREATE TABLE "tree_members" (
	"tree_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" "tree_role" DEFAULT 'viewer' NOT NULL,
	"self_person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tree_members_tree_id_user_id_pk" PRIMARY KEY("tree_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "trees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"owner_id" text NOT NULL,
	"code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tree_id" uuid NOT NULL,
	"partner_a" uuid NOT NULL,
	"partner_b" uuid NOT NULL,
	"status" "union_status" DEFAULT 'married' NOT NULL,
	"start_year" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "unions_distinct" CHECK ("unions"."partner_a" <> "unions"."partner_b")
);
--> statement-breakpoint
ALTER TABLE "change_log" ADD CONSTRAINT "change_log_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parent_child" ADD CONSTRAINT "parent_child_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parent_child" ADD CONSTRAINT "parent_child_child_id_persons_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."persons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parent_child" ADD CONSTRAINT "parent_child_parent_id_persons_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."persons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_links" ADD CONSTRAINT "person_links_from_tree_id_trees_id_fk" FOREIGN KEY ("from_tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_links" ADD CONSTRAINT "person_links_from_person_id_persons_id_fk" FOREIGN KEY ("from_person_id") REFERENCES "public"."persons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_links" ADD CONSTRAINT "person_links_to_tree_id_trees_id_fk" FOREIGN KEY ("to_tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_links" ADD CONSTRAINT "person_links_to_person_id_persons_id_fk" FOREIGN KEY ("to_person_id") REFERENCES "public"."persons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persons" ADD CONSTRAINT "persons_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tree_members" ADD CONSTRAINT "tree_members_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unions" ADD CONSTRAINT "unions_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unions" ADD CONSTRAINT "unions_partner_a_persons_id_fk" FOREIGN KEY ("partner_a") REFERENCES "public"."persons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unions" ADD CONSTRAINT "unions_partner_b_persons_id_fk" FOREIGN KEY ("partner_b") REFERENCES "public"."persons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "change_log_tree_idx" ON "change_log" USING btree ("tree_id","at");--> statement-breakpoint
CREATE INDEX "parent_child_tree_idx" ON "parent_child" USING btree ("tree_id");--> statement-breakpoint
CREATE INDEX "person_links_to_tree_idx" ON "person_links" USING btree ("to_tree_id","status");--> statement-breakpoint
CREATE INDEX "person_links_from_tree_idx" ON "person_links" USING btree ("from_tree_id","status");--> statement-breakpoint
CREATE INDEX "persons_tree_idx" ON "persons" USING btree ("tree_id") WHERE "persons"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "tree_members_user_idx" ON "tree_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trees_code_idx" ON "trees" USING btree ("code");--> statement-breakpoint
CREATE INDEX "trees_owner_idx" ON "trees" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "unions_tree_idx" ON "unions" USING btree ("tree_id");