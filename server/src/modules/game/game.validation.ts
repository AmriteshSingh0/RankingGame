import { z } from "zod";

export const startGameSchema = z.object({
  teams: z
    .array(z.string().trim().min(1, "Team name cannot be empty").max(60))
    .min(1, "At least 1 team is required")
    .max(5, "Maximum 5 teams allowed"),
  rounds: z
    .array(
      z.object({
        roundNumber: z.coerce.number().int().min(1).max(5).optional(),
        listId: z.coerce
          .number()
          .int()
          .positive("listId must be a positive integer"),
      })
    )
    .min(1, "At least 1 round is required")
    .max(5, "Maximum 5 rounds allowed"),
  guessesPerRound: z.coerce
    .number()
    .int()
    .min(1, "At least 1 guess per round is required")
    .max(10, "Maximum 10 guesses per round allowed")
    .default(3),
  userId: z.string().trim().min(1).max(120).optional(),
});

export const submitGuessSchema = z.object({
  sessionId: z.string().uuid("sessionId must be a valid UUID"),
  guess: z
    .string()
    .trim()
    .min(1, "Please enter an item name")
    .max(200, "Guess is too long"),
});

export const sessionIdParamsSchema = z.object({
  sessionId: z.string().uuid("sessionId must be a valid UUID"),
});

export const gameResultIdParamsSchema = z.object({
  id: z.coerce.number().int().positive("Result id must be a positive integer"),
});

export const gameHistoryQuerySchema = z.object({
  userId: z.string().trim().min(1).max(120).optional(),
  listId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
