import type { Request, Response } from "express";
import { parseWithZod } from "../../middleware/validate.js";
import * as categoriesService from "./categories.service.js";
import { categorySlugParamsSchema } from "./categories.validation.js";

export async function listCategories(_req: Request, res: Response) {
  const data = await categoriesService.getAllCategories();
  res.json({ success: true, data });
}

export async function listCategoryLists(req: Request, res: Response) {
  const { slug } = parseWithZod(categorySlugParamsSchema, req.params);
  const data = await categoriesService.getCategoryListsBySlug(slug);
  res.json({ success: true, data });
}
