import type { Request, Response } from "express";
import { parseWithZod } from "../../middleware/validate.js";
import * as aiService from "./ai.service.js";
import { generateListRequestSchema } from "./ai.validation.js";

export async function generateCustomList(req: Request, res: Response) {
  const body = parseWithZod(generateListRequestSchema, req.body);
  const result = await aiService.generateOrGetCustomList(body);

  res.status(result.cached ? 200 : 201).json({
    success: true,
    data: result,
  });
}
