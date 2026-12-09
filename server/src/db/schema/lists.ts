import {
    index,
    integer,
    pgEnum,
    pgTable,
    serial,
    text,
    timestamp,
    varchar,
} from "drizzle-orm/pg-core";
import { categories } from "./categories.js";

export const listTypeEnum = pgEnum("list_type", ["predefined", "ai_generated"]);
export const listStatusEnum = pgEnum("list_status", [
    "pending",
    "ready",
    "failed",
]);

export const lists = pgTable(
    "lists",
    {
        id: serial("id").primaryKey(),
        categoryId: integer("category_id")
            .notNull()
            .references(() => categories.id, { onDelete: "restrict" }),
        title: varchar("title", { length: 200 }).notNull(),
        slug: varchar("slug", { length: 220 }).notNull().unique(),
        type: listTypeEnum("type").notNull(),
        canonicalKey: varchar("canonical_key", { length: 255 }).unique(),
        generationPrompt: text("generation_prompt"),
        status: listStatusEnum("status").notNull().default("ready"),
        createdBy: varchar("created_by", { length: 120 }),
        createdAt: timestamp("created_at", { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        index("idx_lists_category_id").on(table.categoryId),
        index("idx_lists_status").on(table.status),
    ]
);

export type List = typeof lists.$inferSelect;
export type NewList = typeof lists.$inferInsert;