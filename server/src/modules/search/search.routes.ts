import { Router } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { searchListItem } from "./search.controller.js";

export const searchRouter = Router();

searchRouter.get("/:listId/search", asyncHandler(searchListItem));
