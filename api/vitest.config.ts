import { defineConfig } from "vitest/config";
import { TEST_DATABASE_URL } from "./test/testDb.js";

export default defineConfig({
  test: {
    env: { NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL },
    globalSetup: ["./test/globalSetup.ts"],
    // Une seule base partagée : les fichiers de test s'exécutent l'un après l'autre.
    fileParallelism: false,
  },
});
