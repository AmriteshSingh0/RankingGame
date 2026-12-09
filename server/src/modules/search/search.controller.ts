import type { Request, Response } from "express";
import { parseWithZod } from "../../middleware/validate.js";
import * as searchService from "./search.service.js";
import { searchParamsSchema, searchQuerySchema } from "./search.validation.js";

export async function searchListItem(req: Request, res: Response) {
  const { listId } = parseWithZod(searchParamsSchema, req.params);
  const { q } = parseWithZod(searchQuerySchema, req.query);
  const data = await searchService.searchItemRank(listId, q);
  res.json({ success: true, data });
}
