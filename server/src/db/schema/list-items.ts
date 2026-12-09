import { sql } from "drizzle-orm";
import {
    check,
    index,
    integer,
    pgTable,
    serial,
    unique,
    varchar,
} from "drizzle-orm/pg-core";
import { lists } from "./lists.js";

export const listItems = pgTable(
    "list_items",
    {
        id: serial("id").primaryKey(),
        listId: integer("list_id")
            .notNull()
            .references(() => lists.id, { onDelete: "cascade" }),
        name: varchar("name", { length: 255 }).notNull(),
        normalizedName: varchar("normalized_name", { length: 255 }).notNull(),
        rank: integer("rank").notNull(),
    },
    (table) => [
        unique("uq_list_items_list_rank").on(table.listId, table.rank),
        unique("uq_list_items_list_normalized_name").on(
            table.listId,
            table.normalizedName
        ),
        index("idx_list_items_search").on(table.listId, table.normalizedName),
        check(
            "chk_list_items_rank_range",
            sql`${table.rank} >= 1 AND ${table.rank} <= 100`
        ),
    ]
);

export type ListItem = typeof listItems.$inferSelect;
export type NewListItem = typeof listItems.$inferInsert;