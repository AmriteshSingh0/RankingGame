import cors from "cors";
import express from "express";
import { sql } from "drizzle-orm";
import { env } from "./config/env.js";
import { db } from "./db/index.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { aiRouter } from "./modules/ai/ai.routes.js";
import { categoriesRouter } from "./modules/categories/categories.routes.js";
import { gameRouter } from "./modules/game/game.routes.js";
import { listsRouter } from "./modules/lists/lists.routes.js";
import { searchRouter } from "./modules/search/search.routes.js";
import { asyncHandler } from "./utils/async-handler.js";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  app.get(
    "/api/health",
    asyncHandler(async (_req, res) => {
      await db.execute(sql`SELECT 1`);
      res.json({
        success: true,
        data: {
          status: "ok",
          timestamp: new Date().toISOString(),
        },
      });
    })
  );

  app.use("/api/categories", categoriesRouter);
  app.use("/api/lists", aiRouter);
  app.use("/api/lists", searchRouter);
  app.use("/api/lists", listsRouter);
  app.use("/api/game", gameRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
