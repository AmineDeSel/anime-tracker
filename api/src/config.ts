import "dotenv/config";
import { z } from "zod";

// La configuration est validée au démarrage : si une variable manque ou est invalide,
// l'API refuse de démarrer avec un message clair plutôt que de planter plus tard.
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Configuration invalide :", z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = parsed.data;
