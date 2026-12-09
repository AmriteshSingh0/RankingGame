import { Router } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { generateCustomList } from "./ai.controller.js";

export const aiRouter = Router();

aiRouter.post("/generate", asyncHandler(generateCustomList));
