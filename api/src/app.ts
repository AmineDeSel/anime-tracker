import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { loadUser } from "./auth/middleware.js";
import { authRouter, type AuthLimits } from "./auth/routes.js";
import type { Catalog } from "./anilist/catalog.js";
import { catalogRouter } from "./routes/catalog.js";
import { healthRouter, type DbCheck } from "./routes/health.js";
import { trackingRouter } from "./routes/tracking.js";
import { sameOrigin } from "./security/sameOrigin.js";

export interface AppDeps {
  checkDb: DbCheck;
  /** Nombre de proxys de confiance (Nginx en production). */
  trustProxy?: number;
  authLimits: AuthLimits;
  catalog: Catalog;
}

export function createApp(deps: AppDeps) {
  const app = express();

  // En-têtes de sécurité HTTP standards ; on ne révèle pas qu'on utilise Express.
  app.disable("x-powered-by");
  app.set("trust proxy", deps.trustProxy ?? 0);
  app.use(helmet());
  // Corps JSON limités en taille pour éviter les requêtes démesurées.
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser());
  app.use("/api", sameOrigin);

  app.use("/api/health", healthRouter(deps.checkDb));

  // Toutes les routes suivantes connaissent l'utilisateur connecté, s'il y en a un.
  app.use("/api", loadUser);
  app.use("/api/auth", authRouter(deps.authLimits));
  app.use("/api", catalogRouter(deps.catalog));
  app.use("/api", trackingRouter(deps.catalog));

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Ressource introuvable" });
  });

  // Dernier filet : on journalise l'erreur, mais on ne renvoie jamais de détail
  // technique (pile, requête SQL...) au client.
  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err?.status === "number" && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? "Erreur interne" : "Requête invalide" });
  };
  app.use(errorHandler);

  return app;
}
