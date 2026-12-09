import { z } from "zod";

export const listIdParamsSchema = z.object({
  listId: z.coerce.number().int().positive("listId must be a positive integer"),
});

export const listItemsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).max(99).optional(),
});
