import { z } from "zod";

export const categorySlugParamsSchema = z.object({
  slug: z.string().trim().min(1, "Category slug is required").max(140),
});
