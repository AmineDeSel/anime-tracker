import { config } from "./config.js";
import { prisma } from "./db.js";
import { createApp } from "./app.js";
import { Catalog } from "./anilist/catalog.js";
import { HttpAniListApi } from "./anilist/client.js";

const app = createApp({
  trustProxy: config.TRUST_PROXY,
  catalog: new Catalog(new HttpAniListApi()),
  authLimits: {
    loginFailures: config.LOGIN_MAX_FAILURES,
    registrations: config.REGISTER_MAX_PER_HOUR,
  },
  checkDb: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
});

const server = app.listen(config.PORT, () => {
  console.log(`API à l'écoute sur le port ${config.PORT} (${config.NODE_ENV})`);
});

// Arrêt propre (docker stop, systemctl stop) : on ferme les connexions en cours.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  });
}
