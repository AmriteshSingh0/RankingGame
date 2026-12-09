CREATE TYPE "public"."list_status" AS ENUM('pending', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."list_type" AS ENUM('predefined', 'ai_generated');--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"slug" varchar(140) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "lists" (
	"id" serial PRIMARY KEY NOT NULL,
	"category_id" integer NOT NULL,
	"title" varchar(200) NOT NULL,
	"slug" varchar(220) NOT NULL,
	"type" "list_type" NOT NULL,
	"canonical_key" varchar(255),
	"generation_prompt" text,
	"status" "list_status" DEFAULT 'ready' NOT NULL,
	"created_by" varchar(120),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lists_slug_unique" UNIQUE("slug"),
	CONSTRAINT "lists_canonical_key_unique" UNIQUE("canonical_key")
);
--> statement-breakpoint
CREATE TABLE "list_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"list_id" integer NOT NULL,
	"name" varchar(255) NOT NULL,
	"normalized_name" varchar(255) NOT NULL,
	"rank" integer NOT NULL,
	CONSTRAINT "uq_list_items_list_rank" UNIQUE("list_id","rank"),
	CONSTRAINT "uq_list_items_list_normalized_name" UNIQUE("list_id","normalized_name"),
	CONSTRAINT "chk_list_items_rank_range" CHECK ("list_items"."rank" >= 1 AND "list_items"."rank" <= 100)
);
--> statement-breakpoint
CREATE TABLE "list_item_aliases" (
	"id" serial PRIMARY KEY NOT NULL,
	"list_item_id" integer NOT NULL,
	"alias" varchar(255) NOT NULL,
	"normalized_alias" varchar(255) NOT NULL,
	CONSTRAINT "uq_aliases_item_normalized" UNIQUE("list_item_id","normalized_alias")
);
--> statement-breakpoint
CREATE TABLE "game_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" varchar(120),
	"list_id" integer NOT NULL,
	"score" integer NOT NULL,
	"total_questions" integer NOT NULL,
	"answers" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_items" ADD CONSTRAINT "list_items_list_id_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_item_aliases" ADD CONSTRAINT "list_item_aliases_list_item_id_list_items_id_fk" FOREIGN KEY ("list_item_id") REFERENCES "public"."list_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_results" ADD CONSTRAINT "game_results_list_id_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_lists_category_id" ON "lists" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "idx_lists_status" ON "lists" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_list_items_search" ON "list_items" USING btree ("list_id","normalized_name");--> statement-breakpoint
CREATE INDEX "idx_aliases_normalized_alias" ON "list_item_aliases" USING btree ("normalized_alias");--> statement-breakpoint
CREATE INDEX "idx_game_results_list_id" ON "game_results" USING btree ("list_id");--> statement-breakpoint
CREATE INDEX "idx_game_results_user_id" ON "game_results" USING btree ("user_id");