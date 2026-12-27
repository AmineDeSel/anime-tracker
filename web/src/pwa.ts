// ENF-04 : service worker de la PWA, en production seulement (en dev, il gênerait le
// rechargement à chaud de Vite). Le fichier /sw.js est généré au build (pwa/plugin.ts).
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      // Nouvelle version du site : elle s'active dès qu'elle est prête. Les pages chargent
      // déjà le réseau d'abord ; ceci libère seulement les anciens fichiers en cache.
      reg.addEventListener("updatefound", () => {
        const next = reg.installing;
        next?.addEventListener("statechange", () => {
          if (next.state === "installed" && navigator.serviceWorker.controller) next.postMessage("skipWaiting");
        });
      });
    }).catch(() => {
      // Sans service worker, l'application fonctionne normalement (hors installation).
    });
  });
}
