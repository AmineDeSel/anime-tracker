import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { healthRouter, type DbCheck } from "./routes/health.js";

export interface AppDeps {
  checkDb: DbCheck;
}

export function createApp(deps: AppDeps) {
  const app = express();

  // En-têtes de sécurité HTTP standards ; on ne révèle pas qu'on utilise Express.
  app.disable("x-powered-by");
  app.use(helmet());
  // Corps JSON limités en taille pour éviter les requêtes démesurées.
  app.use(express.json({ limit: "10kb" }));

  app.use("/api/health", healthRouter(deps.checkDb));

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
