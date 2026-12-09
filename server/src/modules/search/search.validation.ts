import { z } from "zod";

export const searchParamsSchema = z.object({
  listId: z.coerce.number().int().positive("listId must be a positive integer"),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1, "Search query parameter 'q' is required").max(200),
});
