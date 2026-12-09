import { Router } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import {
  listCategories,
  listCategoryLists,
} from "./categories.controller.js";

export const categoriesRouter = Router();

categoriesRouter.get("/", asyncHandler(listCategories));
categoriesRouter.get("/:slug/lists", asyncHandler(listCategoryLists));
