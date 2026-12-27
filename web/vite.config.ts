import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { serviceWorker } from "./pwa/plugin";

// En dev, le front appelle /api/... sur le même domaine et Vite relaie vers l'API.
// Pas de CORS à ouvrir : en production, Nginx fera le même relais (avec proxy_set_header Host $host).
const apiTarget = process.env.API_URL ?? "http://localhost:3000";

export default defineConfig({
  plugins: [react(), serviceWorker()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      // changeOrigin: false conserve l'en-tête Host du navigateur : l'API le compare à
      // l'en-tête Origin pour bloquer les requêtes d'autres sites (CSRF).
      "/api": { target: apiTarget, changeOrigin: false },
    },
  },
  // vite preview (build de production en local) : même relais vers l'API qu'en dev.
  preview: {
    port: 4173,
    proxy: {
      "/api": { target: apiTarget, changeOrigin: false },
    },
  },
});
