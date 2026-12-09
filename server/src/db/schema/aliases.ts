import {
    index,
    integer,
    pgTable,
    serial,
    unique,
    varchar,
} from "drizzle-orm/pg-core";
import { listItems } from "./list-items.js";

export const listItemAliases = pgTable(
    "list_item_aliases",
    {
        id: serial("id").primaryKey(),
        listItemId: integer("list_item_id")
            .notNull()
            .references(() => listItems.id, { onDelete: "cascade" }),
        alias: varchar("alias", { length: 255 }).notNull(),
        normalizedAlias: varchar("normalized_alias", { length: 255 }).notNull(),
    },
    (table) => [
        unique("uq_aliases_item_normalized").on(
            table.listItemId,
            table.normalizedAlias
        ),
        index("idx_aliases_normalized_alias").on(table.normalizedAlias),
    ]
);

export type ListItemAlias = typeof listItemAliases.$inferSelect;
export type NewListItemAlias = typeof listItemAliases.$inferInsert;