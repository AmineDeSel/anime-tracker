import "dotenv/config";
import { z } from "zod";

// La configuration est validée au démarrage : si une variable manque ou est invalide,
// l'API refuse de démarrer avec un message clair plutôt que de planter plus tard.
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  // Nombre de proxys de confiance devant l'API (1 derrière Nginx en production, 0 en local).
  // Sert à lire la vraie adresse IP du client pour limiter les tentatives de connexion.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Configuration invalide :", z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = {
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === "production",
};
