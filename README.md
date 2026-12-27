# Anime tracker

Webapp de suivi d'animes : catalogue [AniList](https://anilist.co), saisons regroupées en séries, suivi épisode par épisode.

La spécification fonctionnelle (oracle de la recette) est dans [`docs/`](docs/). Notes de version : [`docs/notes-de-version/`](docs/notes-de-version/). Pour lancer et tester l'application en local : [guide QA](docs/guide-qa.md). Le travail de QA (plan de test, cas de test, automatisation) vit dans le dépôt `anime-tracker-qa`.

## Lancer l'application en local

Prérequis : Docker avec le plugin Compose.

```bash
docker compose up --build
```

| Service | Adresse |
| --- | --- |
| Front (React + Vite) | http://localhost:5173 |
| API (Express) | http://localhost:3000/api/health |
| PostgreSQL | `localhost:5432`, base `anime_tracker` |

Le code de `api/` et `web/` est rechargé à chaud. Pour tout arrêter : `docker compose down` (ajouter `-v` pour effacer aussi la base).

## Limitation des tentatives (ENF-08)

Par défaut, l'API refuse la connexion après 10 échecs en 15 minutes depuis une même adresse IP, et l'inscription au-delà de 20 par heure. Les tests automatisés partent tous de la même adresse : pour ne pas être bloqués, ils peuvent relever ces seuils au lancement.

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `LOGIN_MAX_FAILURES` | 10 | Échecs de connexion autorisés par adresse IP et par fenêtre de 15 minutes |
| `REGISTER_MAX_PER_HOUR` | 20 | Inscriptions autorisées par adresse IP et par heure |

```bash
LOGIN_MAX_FAILURES=1000 REGISTER_MAX_PER_HOUR=1000 docker compose up -d
```

Les compteurs sont gardés en mémoire : redémarrer l'API (`docker compose restart api`) les remet à zéro. Pour tester ENF-08 lui-même, garder les valeurs par défaut.

## Structure

| Dossier | Contenu |
| --- | --- |
| `api/` | API REST : Node 24, Express 5, TypeScript, Prisma 7 (PostgreSQL) |
| `web/` | Front : React 19, Vite, TypeScript |
| `docs/` | Expression de besoin, périmètre, questions du dev au PO |

## Commandes utiles (dans `api/`)

```bash
npm test                 # tests du dev (Vitest), base de test dédiée : lancer d'abord `docker compose up -d db`
npm run typecheck        # vérification des types
npm run prisma:migrate   # crée une migration après un changement de schéma (base lancée)
```

## Application installable (PWA, ENF-04)

Le service worker n'est actif que dans la version de production : en dev (`docker compose up`), Vite recharge le code à chaud et la PWA n'est pas installable. Pour la tester en local (l'API doit tourner) :

```sh
cd web
npm run build && npm run preview   # http://localhost:4173
```

- Installation : sur ordinateur, icône d'installation dans la barre d'adresse (Chrome, Edge) ; sur Android, « Ajouter à l'écran d'accueil » ; sur iPhone, Partager puis « Sur l'écran d'accueil ».
- Hors ligne, l'application s'ouvre et affiche « Vous êtes hors ligne » ; rien n'est enregistré ni affiché tant que le réseau n'est pas revenu.
- Le service worker ne met en cache que les fichiers de l'application, jamais les réponses de l'API : aucune donnée d'utilisateur ne reste dans le navigateur.
- Les icônes sont dans `web/public/icons/` ; `icon.svg` est le dessin d'origine.

## Notes pour la production

- `NODE_ENV=production` : cookie de session `__Host-sid`, réservé au HTTPS (ENF-07).
- `TRUST_PROXY=1` derrière Nginx, pour que la limitation des tentatives de connexion voie la vraie adresse IP du client.
- Nginx doit transmettre l'en-tête `Host` d'origine (`proxy_set_header Host $host;`) : l'API le compare à l'en-tête `Origin` pour bloquer les requêtes venant d'autres sites.
- HTTPS obligatoire pour la PWA (hors `localhost`) : sans lui, ni service worker ni installation.
- Nginx : servir `web/dist/` ; `sw.js`, `index.html` et `manifest.webmanifest` avec `Cache-Control: no-cache` (pour que les mises à jour soient vues), `assets/` avec un cache long (`max-age=31536000, immutable` : leurs noms changent à chaque version) ; toute autre adresse hors `/api/` renvoie `index.html` (`try_files $uri /index.html;`).
