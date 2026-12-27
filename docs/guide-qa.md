# Guide QA : lancer et tester l'application en local

Le minimum pour faire tourner Anime tracker sur sa machine et le tester. L'oracle reste la spec : [expression de besoin](Expression%20de%20besoin%20V1%20—%20Gestionnaire%20de%20suivi%20d'animes.md).

## 1. Installer (une seule fois)

Il faut **Git** et **Docker** avec le plugin Compose.

- Docker : suivre la [documentation officielle](https://docs.docker.com/engine/install/) (sur Debian : « Install using the apt repository »). Sur Windows ou macOS : Docker Desktop.
- Linux uniquement, pour utiliser Docker sans `sudo` :

  ```bash
  sudo usermod -aG docker $USER
  ```

  puis se déconnecter de la session et se reconnecter (ou redémarrer).
- Vérifier : `docker compose version` doit afficher une version, sans erreur « permission denied ».

## 2. Lancer une version

```bash
git clone https://github.com/AmineDeSel/anime-tracker.git
cd anime-tracker
git checkout v0.1          # la version à recetter
docker compose up --build
```

Le premier démarrage prend quelques minutes (installation des dépendances, création de la base). C'est prêt quand http://localhost:3000/api/health répond `{"status":"ok","database":"ok"}`.

| Quoi | Adresse |
| --- | --- |
| Application | http://localhost:5173 |
| API | http://localhost:3000/api |
| Base PostgreSQL | `localhost:5432`, base `anime_tracker`, utilisateur et mot de passe `anime` |

La base démarre vide : créer un compte depuis « Inscription », puis chercher un anime.

## 3. Arrêter, repartir de zéro, changer de version

| Besoin | Commande |
| --- | --- |
| Arrêter (les données sont gardées) | `Ctrl+C`, ou `docker compose down` |
| Relancer en arrière-plan | `docker compose up -d` |
| Effacer toutes les données (comptes, listes, cache AniList) | `docker compose down -v` |
| Passer à une autre version | `docker compose down`, `git checkout v0.2`, `docker compose up --build` |
| Voir les journaux de l'API | `docker compose logs -f api` |

La version lancée est celle du dossier : `git describe --tags` l'affiche.

## 4. Pour les tests automatisés (Bruno, Playwright)

- **Limitation des tentatives (ENF-08)** : au-delà de 10 échecs de connexion en 15 minutes ou de 20 inscriptions par heure depuis la même adresse, l'API refuse. Pour une campagne automatisée, relever les seuils :

  ```bash
  LOGIN_MAX_FAILURES=1000 REGISTER_MAX_PER_HOUR=1000 docker compose up -d
  ```

  Pour tester ENF-08 lui-même, garder les valeurs par défaut. `docker compose restart api` remet les compteurs à zéro.
- **Session** : la connexion (`POST /api/auth/login`, corps `{"username": "...", "password": "..."}`) renvoie un cookie `sid` à renvoyer ensuite. Bruno le garde automatiquement d'une requête à l'autre.
- **En-tête `Origin`** : une requête qui modifie des données (POST, PUT, DELETE) avec un en-tête `Origin` d'un autre site est refusée (403). Sans en-tête `Origin` (Bruno, curl, `request` de Playwright), elle passe.
- **Données AniList en direct** : le catalogue vient d'AniList. Un chiffre peut changer d'un jour à l'autre (épisodes sortis d'une série en diffusion) ; AniList limite aussi le nombre de requêtes, d'où une première ouverture parfois lente.
- **Tester la PWA** (installation, hors ligne) : il faut la version de production, voir « Application installable » dans le [README](../README.md).

### Adresses de l'API

| Méthode | Adresse | Rôle |
| --- | --- | --- |
| GET | `/api/health` | État de l'API et de la base |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Inscription, connexion, déconnexion |
| GET | `/api/auth/me` | Utilisateur connecté |
| GET | `/api/genres` | Genres proposés |
| GET | `/api/search?q=...&year=...&page=...` ou `?genre=...` | Recherche |
| GET | `/api/series/:id`, `/api/films/:id` | Fiches, avec le suivi de l'utilisateur (`my`) |
| PUT, DELETE | `/api/series/:id/episodes/:ficheId/:episode` | Cocher, décocher un épisode |
| PUT | `/api/series/:id/status` | Corps `{"status": "wishlist"}` ou `{"status": "dropped"}` |
| DELETE | `/api/series/:id` | Retirer une série de ma liste |
| PUT | `/api/films/:id/status` | Corps `{"status": "wishlist"}`, `"seen"` ou `null` |
| GET | `/api/my-list?status=...` | Ma liste ; `status` : `wishlist`, `watching`, `completed`, `dropped`, `seen` |

Toutes les adresses sauf `/api/health`, l'inscription et la connexion exigent d'être connecté.

## 5. Dépannage

| Symptôme | Cause probable et solution |
| --- | --- |
| `permission denied` en lançant Docker | L'utilisateur n'est pas dans le groupe `docker` : voir l'étape 1, puis se reconnecter. |
| `port is already allocated` (5173, 3000 ou 5432) | Un autre programme utilise le port, souvent un PostgreSQL déjà installé (`sudo systemctl stop postgresql`) ou une autre copie de l'application (`docker ps`). |
| La page ne s'ouvre pas au premier lancement | Les dépendances s'installent encore : attendre, ou suivre `docker compose logs -f api web`. |
| « Trop de tentatives. Réessayez dans quelques minutes. » | Seuils ENF-08 atteints : `docker compose restart api`. |
| « Catalogue momentanément indisponible » | AniList ne répond pas ou limite les requêtes, et rien n'est en cache : réessayer dans une minute. |
| Comportement étrange après un changement de version | Relancer avec `docker compose up --build` ; si besoin, repartir d'une base vide avec `docker compose down -v`. |

## Pour aller plus loin

- [Notes de version](notes-de-version/) : contenu de chaque version et comportements attendus à ne pas ouvrir en anomalie.
- [Questions du dev au PO](questions-dev.md) : choix tranchés pendant le développement.
