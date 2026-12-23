import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// En dev, le front appelle /api/... sur le même domaine et Vite relaie vers l'API.
// Pas de CORS à ouvrir : en production, Nginx fera le même relais.
const apiTarget = process.env.API_URL ?? "http://localhost:3000";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": apiTarget,
    },
  },
});
