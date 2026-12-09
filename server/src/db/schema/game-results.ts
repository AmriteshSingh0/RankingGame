import {
    index,
    integer,
    jsonb,
    pgTable,
    serial,
    timestamp,
    varchar,
} from "drizzle-orm/pg-core";
import { lists } from "./lists.js";

export interface GameAnswerRecord {
    promptItem?: string;
    guessedRank?: number;
    actualRank?: number;
    isCorrect?: boolean;
    pointsAwarded?: number;
    [key: string]: unknown;
}

export const gameResults = pgTable(
    "game_results",
    {
        id: serial("id").primaryKey(),
        userId: varchar("user_id", { length: 120 }),
        listId: integer("list_id")
            .notNull()
            .references(() => lists.id, { onDelete: "cascade" }),
        score: integer("score").notNull(),
        totalQuestions: integer("total_questions").notNull(),
        answers: jsonb("answers").$type<GameAnswerRecord[]>().notNull(),
        createdAt: timestamp("created_at", { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        index("idx_game_results_list_id").on(table.listId),
        index("idx_game_results_user_id").on(table.userId),
    ]
);

export type GameResult = typeof gameResults.$inferSelect;
export type NewGameResult = typeof gameResults.$inferInsert;