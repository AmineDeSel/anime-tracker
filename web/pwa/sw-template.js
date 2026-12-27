// Service worker d'Anime tracker (ENF-04). Généré au build par pwa/plugin.ts :
// la version et la liste des fichiers du build (coquille) y sont inscrites.
//
// Sécurité : rien de ce qui vient de l'API (/api/...) n'est mis en cache. Les données d'un
// utilisateur ne restent donc jamais dans le navigateur, même sur un appareil partagé.
// Seuls les fichiers statiques de l'application (identiques pour tous) sont gardés.

const VERSION = "__VERSION__";
const CACHE = `anime-tracker-${VERSION}`;
const SHELL = __SHELL__;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  // Les fichiers des versions précédentes sont supprimés.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("anime-tracker-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// La page demande d'activer la nouvelle version (après une mise à jour du site).
self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Autres sites (images AniList), API, requêtes autres que GET : le navigateur s'en charge.
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    // Pages : le réseau d'abord (version à jour), la coquille en cache hors ligne.
    event.respondWith(fetch(request).catch(() => caches.match("/index.html", { cacheName: CACHE, ignoreVary: true })));
    return;
  }
  // Fichiers statiques : le cache d'abord (leurs noms changent à chaque version).
  // ignoreVary : un script module est demandé avec un en-tête Origin, la copie en cache sans ;
  // pour des fichiers statiques identiques pour tous, la différence ne compte pas.
  event.respondWith(caches.match(request, { cacheName: CACHE, ignoreVary: true }).then((hit) => hit ?? fetch(request)));
});
