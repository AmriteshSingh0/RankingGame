import type { Request, Response } from "express";
import { parseWithZod } from "../../middleware/validate.js";
import * as gameService from "./game.service.js";
import {
  gameHistoryQuerySchema,
  gameResultIdParamsSchema,
  sessionIdParamsSchema,
  startGameSchema,
  submitGuessSchema,
} from "./game.validation.js";

export async function startGame(req: Request, res: Response) {
  const body = parseWithZod(startGameSchema, req.body);
  const data = await gameService.startGameSession(body);
  res.status(201).json({ success: true, data });
}

export async function getSession(req: Request, res: Response) {
  const { sessionId } = parseWithZod(sessionIdParamsSchema, req.params);
  const data = await gameService.getGameSessionState(sessionId);
  res.json({ success: true, data });
}

export async function submitGame(req: Request, res: Response) {
  const body = parseWithZod(submitGuessSchema, req.body);
  const data = await gameService.submitTeamGuess(body);
  res.json({ success: true, data });
}

export async function getGameResult(req: Request, res: Response) {
  const { id } = parseWithZod(gameResultIdParamsSchema, req.params);
  const data = await gameService.getGameResultById(id);
  res.json({ success: true, data });
}

export async function listGameHistory(req: Request, res: Response) {
  const query = parseWithZod(gameHistoryQuerySchema, req.query);
  const data = await gameService.getGameHistory(query);
  res.json({ success: true, data });
}
