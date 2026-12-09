import { Router } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import {
  getGameResult,
  getSession,
  listGameHistory,
  startGame,
  submitGame,
} from "./game.controller.js";

export const gameRouter = Router();

gameRouter.post("/start", asyncHandler(startGame));
gameRouter.get("/session/:sessionId", asyncHandler(getSession));
gameRouter.post("/submit", asyncHandler(submitGame));
gameRouter.get("/results/:id", asyncHandler(getGameResult));
gameRouter.get("/history", asyncHandler(listGameHistory));
