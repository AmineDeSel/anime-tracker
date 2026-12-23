# Anime tracker

Webapp de suivi d'animes : catalogue [AniList](https://anilist.co), saisons regroupées en séries, suivi épisode par épisode.

La spécification fonctionnelle (oracle de la recette) est dans [`docs/`](docs/). Le travail de QA (plan de test, cas de test, automatisation) vit dans le dépôt `anime-tracker-qa`.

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

## Structure

| Dossier | Contenu |
| --- | --- |
| `api/` | API REST : Node 24, Express 5, TypeScript, Prisma 7 (PostgreSQL) |
| `web/` | Front : React 19, Vite, TypeScript |
| `docs/` | Expression de besoin, périmètre, questions du dev au PO |

## Commandes utiles (dans `api/`)

```bash
npm test                 # tests unitaires du dev (Vitest)
npm run typecheck        # vérification des types
npm run prisma:migrate   # crée une migration après un changement de schéma (base lancée)
```
