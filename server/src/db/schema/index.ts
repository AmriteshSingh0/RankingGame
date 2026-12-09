import { relations } from "drizzle-orm";
import { categories } from "./categories.js";
import { lists } from "./lists.js";
import { listItems } from "./list-items.js";
import { listItemAliases } from "./aliases.js";
import { gameResults } from "./game-results.js";

export * from "./categories.js";
export * from "./lists.js";
export * from "./list-items.js";
export * from "./aliases.js";
export * from "./game-results.js";

export const categoriesRelations = relations(categories, ({ many }) => ({
    lists: many(lists),
}));

export const listsRelations = relations(lists, ({ one, many }) => ({
    category: one(categories, {
        fields: [lists.categoryId],
        references: [categories.id],
    }),
    items: many(listItems),
    gameResults: many(gameResults),
}));

export const listItemsRelations = relations(listItems, ({ one, many }) => ({
    list: one(lists, {
        fields: [listItems.listId],
        references: [lists.id],
    }),
    aliases: many(listItemAliases),
}));

export const listItemAliasesRelations = relations(
    listItemAliases,
    ({ one }) => ({
        listItem: one(listItems, {
            fields: [listItemAliases.listItemId],
            references: [listItems.id],
        }),
    })
);

export const gameResultsRelations = relations(gameResults, ({ one }) => ({
    list: one(lists, {
        fields: [gameResults.listId],
        references: [lists.id],
    }),
}));