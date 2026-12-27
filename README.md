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

## Notes pour la production

- `NODE_ENV=production` : cookie de session `__Host-sid`, réservé au HTTPS (ENF-07).
- `TRUST_PROXY=1` derrière Nginx, pour que la limitation des tentatives de connexion voie la vraie adresse IP du client.
- Nginx doit transmettre l'en-tête `Host` d'origine (`proxy_set_header Host $host;`) : l'API le compare à l'en-tête `Origin` pour bloquer les requêtes venant d'autres sites.
