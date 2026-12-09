import type { Request, Response } from "express";
import { parseWithZod } from "../../middleware/validate.js";
import * as listsService from "./lists.service.js";
import {
  listIdParamsSchema,
  listItemsQuerySchema,
} from "./lists.validation.js";

export async function getAllLists(_req: Request, res: Response) {
  const data = await listsService.getAllReadyLists();
  res.json({ success: true, data });
}

export async function getListById(req: Request, res: Response) {
  const { listId } = parseWithZod(listIdParamsSchema, req.params);
  const data = await listsService.getListDetails(listId);
  res.json({ success: true, data });
}

export async function getListItemsById(req: Request, res: Response) {
  const { listId } = parseWithZod(listIdParamsSchema, req.params);
  const query = parseWithZod(listItemsQuerySchema, req.query);
  const data = await listsService.getListItems(listId, query);
  res.json({ success: true, data });
}
