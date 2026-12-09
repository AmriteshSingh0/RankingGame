import { Router } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import {
  getAllLists,
  getListById,
  getListItemsById,
} from "./lists.controller.js";

export const listsRouter = Router();

listsRouter.get("/", asyncHandler(getAllLists));
listsRouter.get("/:listId", asyncHandler(getListById));
listsRouter.get("/:listId/items", asyncHandler(getListItemsById));
