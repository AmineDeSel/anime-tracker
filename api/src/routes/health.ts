import { Router } from "express";

export type DbCheck = () => Promise<void>;

// GET /api/health : l'API répond, et indique si la base est joignable.
// Utilisé par Docker Compose, puis par la supervision sur le serveur.
export function healthRouter(checkDb: DbCheck): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    try {
      await checkDb();
      res.json({ status: "ok", database: "ok" });
    } catch {
      res.status(503).json({ status: "degraded", database: "unreachable" });
    }
  });

  return router;
}
