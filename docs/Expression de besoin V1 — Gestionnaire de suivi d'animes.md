# Expression de besoin V1 — Gestionnaire de suivi d'animes

12 nov. 2026 · @Amine

## Statut du document

Version 1.3 du 21 décembre 2026. La version 1.1 a été réécrite par le PO après la perte de la version 1.0. Les décisions de la V1.0 sont reprises ; la numérotation des RG et des hypothèses est nouvelle.

| Rôle | Qui | Responsabilité |
| --- | --- | --- |
| PO | Claude | Rédige et fait évoluer ce document, répond aux questions de la QA |
| QA | Amine | Revue statique, référentiel d'exigences, cas de test, recette, anomalies |

Ce document est l'oracle de la recette : en cas d'écart entre l'application et ce texte, c'est le texte qui fait foi, jusqu'à décision contraire du PO.

## Contexte et objectifs

L'application permet à un utilisateur de suivre les animes qu'il regarde, épisode par épisode, et de découvrir de nouveaux animes proches de ses goûts.

- Le catalogue (titres, saisons, épisodes, genres, tags, dates de diffusion) vient de l'API publique AniList (GraphQL). L'application ne le modifie pas.
- Les données de l'utilisateur (compte, épisodes vus, statuts, favoris) sont stockées dans la base de l'application.
- Problème résolu : sur AniList, chaque saison est une fiche séparée, ce qui rend le suivi d'une série complète pénible. L'application regroupe les saisons en séries.

## Périmètre et versions

Chaque version fait l'objet de sa propre recette avant de passer à la suivante.

| Version | Contenu |
| --- | --- |
| V1 | Compte, recherche, fiche série, fiche film, suivi des épisodes et statuts, ma liste, favoris, wishlist, suggestions |
| V2 | Amis : demandes, consultation de la liste d'un ami, visibilité |
| V3 | Annonces des suites des animes de ma liste |

Hors périmètre V1 : amis et visibilité des listes, annonces de suites, notes et critiques, récupération de mot de passe, application mobile, import depuis AniList ou MyAnimeList, interface en anglais.

## Glossaire

| Terme | Définition |
| --- | --- |
| Fiche AniList | Une entrée du catalogue AniList : une saison, un film, un OAV ou un spécial |
| Saison | Fiche AniList de format série TV (ou ONA) |
| OAV / spécial | Fiche AniList de format OVA ou SPECIAL |
| Série | Regroupement fait par l'application : des saisons reliées par une relation suite ou préquelle, plus leurs OAV et spéciaux |
| Film | Fiche AniList de format MOVIE, toujours traitée comme une entité à part |
| Spin-off | Fiche reliée par une relation spin-off ; elle démarre sa propre série |
| Épisode sorti | Épisode dont la date de diffusion, selon AniList, est passée |
| En diffusion | Saison dont AniList indique le statut « en cours de diffusion » |
| Ma liste | Ensemble des séries et films auxquels l'utilisateur a donné un statut |

## Règles de gestion V1

La V1 compte 38 règles, numérotées RG-01 à RG-38 et regroupées par module. RG-38, ajoutée en 1.3, se trouve dans le module Compte : les numéros existants ne changent pas.

### Compte

- **RG-01** Un visiteur crée un compte avec un nom d'utilisateur et un mot de passe. Le nom d'utilisateur est unique, fait 3 à 20 caractères et ne contient que des lettres, des chiffres et le tiret bas.
- **RG-02** Le mot de passe fait au moins 8 caractères et contient au moins une lettre et un chiffre.
- **RG-03** En cas d'échec de connexion, le message est « Identifiant ou mot de passe incorrect », sans préciser lequel des deux est faux.
- **RG-04** Toutes les pages sauf l'accueil, l'inscription et la connexion nécessitent d'être connecté. Un visiteur non connecté est redirigé vers la connexion.
- **RG-05** Un utilisateur ne peut consulter ni modifier les données d'un autre utilisateur.
- **RG-06** L'utilisateur peut se déconnecter à tout moment.
- **RG-38** Un utilisateur qui saisit son nom d'utilisateur et son mot de passe corrects est connecté.

### Recherche

- **RG-07** La recherche se fait par nom ou par genre, avec un filtre année optionnel.
- **RG-08** La recherche par nom porte sur les titres romaji, anglais et natif, et nécessite au moins 2 caractères. Un titre correspond s'il contient le texte saisi, sans distinction entre majuscules et minuscules.
- **RG-09** Les résultats affichent une seule entrée par série. Chaque film a sa propre entrée.
- **RG-10** Chaque résultat affiche le titre, l'image, le type (série ou film) et l'année de début.
- **RG-11** Les résultats sont paginés par 20. Sans résultat, le message « Aucun résultat » s'affiche.

### Fiche série

- **RG-12** Une série regroupe les saisons reliées entre elles par une relation suite ou préquelle, ainsi que leurs OAV et spéciaux.
- **RG-13** Une fiche reliée par une relation spin-off forme sa propre série. La fiche série affiche un lien vers elle.
- **RG-14** La fiche série affiche le titre, l'image, le synopsis, les genres, les saisons puis les OAV et spéciaux par ordre de diffusion, et le statut de l'utilisateur. Les épisodes de chaque saison, OAV ou spécial s'affichent sur cette fiche, où l'utilisateur les coche.
- **RG-15** Les films reliés à la série ne font pas partie de la série. La fiche série affiche un lien vers chacun d'eux.

### Fiche film

- **RG-16** La fiche film affiche le titre, l'image, le synopsis, les genres, la durée, le statut de l'utilisateur et un lien vers chaque série reliée, s'il y en a.

### Suivi des épisodes

- **RG-17** Les épisodes de chaque saison, OAV ou spécial sont numérotés de 1 à N.
- **RG-18** L'utilisateur coche ou décoche librement les épisodes, dans n'importe quel ordre.
- **RG-19** Pour une saison en diffusion, seuls les épisodes sortis sont cochables. Les suivants sont affichés mais désactivés.

### Statuts d'une série

- **RG-20** Une série a l'un des statuts suivants : wishlist, en cours, terminé, arrêté. Une série sans statut n'est pas dans ma liste.
- **RG-21** Quand l'utilisateur coche un épisode d'une série sans statut, en wishlist ou arrêtée, la série passe en cours.
- **RG-22** Quand tous les épisodes des saisons de la série sont cochés et qu'aucune de ses saisons n'est en diffusion, la série passe à terminé. Les OAV et spéciaux ne comptent pas.
- **RG-23** Quand l'utilisateur décoche un épisode d'une saison d'une série terminée, la série repasse en cours.
- **RG-24** L'utilisateur peut passer manuellement une série en cours à arrêté.
- **RG-25** L'utilisateur peut retirer une série de sa liste après confirmation. Son statut et ses épisodes cochés sont alors supprimés.

### Statuts d'un film

- **RG-26** Un film est en wishlist, vu ou hors liste. L'utilisateur change ce statut manuellement.

### Ma liste

- **RG-27** Ma liste affiche les séries et les films ayant un statut, filtrables par statut.
- **RG-28** Pour chaque série, ma liste affiche la progression sous la forme « x / y épisodes vus ». Seuls les épisodes des saisons sont comptés, pas ceux des OAV et spéciaux.
- **RG-29** Ma liste est triée par date de dernière modification, de la plus récente à la plus ancienne.

### Wishlist

- **RG-30** L'utilisateur ajoute en wishlist une série sans statut ou un film hors liste, depuis sa fiche ou depuis les résultats de recherche.
- **RG-31** La wishlist est la vue de ma liste filtrée sur le statut wishlist.

### Favoris

- **RG-32** Peuvent être mis en favori : les séries en cours ou terminées, et les films vus.
- **RG-33** Un utilisateur a au maximum 10 favoris. L'ajout d'un 11e est refusé avec le message « Vous avez déjà 10 favoris. Retirez-en un pour en ajouter un autre. »
- **RG-34** Les favoris s'affichent dans l'ordre d'ajout. Il n'y a pas de tri manuel. L'utilisateur peut retirer un favori à tout moment.

### Suggestions

- **RG-35** L'utilisateur sélectionne de 1 à 3 animes. L'application calcule les 3 tags les plus fréquents parmi leurs tags, en excluant les tags marqués spoiler par AniList. Une égalité est départagée par l'ordre de sélection des animes, puis par le pourcentage de pertinence AniList du tag.
- **RG-36** L'application tire au hasard jusqu'à 10 animes possédant les 3 tags. S'il y en a moins de 10, la liste est complétée par des animes possédant 2 des 3 tags.
- **RG-37** Les animes déjà dans ma liste, quel que soit leur statut, sont exclus des suggestions. Chaque suggestion affiche son titre, son image et les tags qu'elle partage avec le top 3.

## Exigences non fonctionnelles V1

L'application est un site web utilisable sur téléphone et sur ordinateur, hébergé en ligne.

- **ENF-01** L'application s'utilise dans un navigateur, sur téléphone et sur ordinateur, sans application à installer.
- **ENF-02** Toutes les pages sont utilisables sans défilement horizontal pour une largeur d'écran de 360 à 1920 pixels.
- **ENF-03** Navigateurs supportés : dernières versions de Chrome, Firefox et Edge sur ordinateur, Chrome sur Android, Safari sur iOS.
- **ENF-04** L'application peut être ajoutée à l'écran d'accueil d'un téléphone (PWA).
- **ENF-05** Si AniList ne répond pas ou refuse une requête, l'application affiche les données en cache si elles existent. Sinon, elle affiche « Catalogue momentanément indisponible, réessayez dans une minute ». Les données de l'utilisateur restent consultables.
- **ENF-06** Les mots de passe sont stockés hachés, jamais en clair.
- **ENF-07** L'application n'est accessible qu'en HTTPS.

## Hypothèses du PO à challenger

Ces choix ont été faits par le PO sans validation. La QA peut les contester pendant la revue ; ceux qu'on garde deviendront des règles. H4 et H9 ont été abandonnées en 1.3 et H11 a été ajoutée.

| # | Hypothèse | Règles concernées |
| --- | --- | --- |
| H1 | Un OAV ou un spécial est rattaché à une série s'il a une relation AniList, de n'importe quel type, avec l'une de ses saisons. | RG-12 |
| H2 | Les fiches AniList marquées « adulte » sont exclues du catalogue. | RG-07 |
| H3 | Les données AniList sont mises en cache dans la base de l'application et rafraîchies quand elles ont plus de 24 heures. | RG-19, RG-22 |
| H4 | Abandonnée en 1.3 : les OAV et spéciaux ne comptent plus dans le calcul. | RG-22, RG-28 |
| H5 | Une saison dont AniList ne donne pas le nombre d'épisodes n'a aucun épisode cochable. | RG-17, RG-19 |
| H6 | Le filtre année retient une série si l'une de ses saisons a démarré cette année-là. | RG-07 |
| H7 | La recherche par genre propose la liste fixe des genres AniList. | RG-07 |
| H8 | Les animes sélectionnés pour les suggestions peuvent être pris hors de ma liste, depuis la recherche. | RG-35 |
| H9 | Abandonnée en 1.3 : un film peut être relié à plusieurs séries. | RG-15, RG-16 |
| H10 | Ma liste n'a pas de taille maximale. | RG-27 |
| H11 | Un OAV ou un spécial qui n'est relié à aucune saison forme sa propre série. Ses épisodes comptent alors comme ceux d'une saison. | RG-12, RG-22, RG-28 |

## Historique du document

| Version | Date | Auteur | Changement |
| --- | --- | --- | --- |
| 1.3 | 21 décembre 2026 | PO | Suite à la revue QA : ajout de RG-38 (connexion) ; RG-08 (correspondance des titres), RG-14 (épisodes sur la fiche), RG-16 (plusieurs séries reliées), RG-21 (reprise d'une série arrêtée), RG-22, RG-23 et RG-28 (OAV et spéciaux exclus du calcul) ; H4 et H9 abandonnées, H11 ajoutée |
| 1.2 | 12 novembre 2026 | PO | Ajout des exigences non fonctionnelles ENF-01 à ENF-07 (usage mobile, hébergement, indisponibilité d'AniList) ; H3 : cache en base |
| 1.1 | 12 novembre 2026 | PO | Réécriture après perte de la 1.0, nouvelle numérotation des RG et des hypothèses |
| 1.0 | novembre 2026 | PO | Première version (perdue) |
