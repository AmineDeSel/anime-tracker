# Expression de besoin V1 — Gestionnaire de suivi d'animes

12 nov. 2026 · @Amine

## Statut du document

Version 1.10 du 27 décembre 2026. La version 1.1 a été réécrite par le PO après la perte de la version 1.0. Les décisions de la V1.0 sont reprises ; la numérotation des RG et des hypothèses est nouvelle.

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
| Saison | Fiche AniList de format série TV (ou ONA, ou TV_SHORT pour les épisodes courts) |
| OAV / spécial | Fiche AniList de format OVA ou SPECIAL |
| Série | Regroupement fait par l'application : des saisons reliées par une relation suite ou préquelle, directement ou par l'intermédiaire d'un film, d'un OAV ou d'un spécial, plus leurs OAV et spéciaux |
| Film | Fiche AniList de format MOVIE, toujours traitée comme une entité à part |
| Spin-off | Fiche reliée par une relation spin-off ; elle démarre sa propre série |
| Épisode sorti | Épisode dont la date de diffusion, selon AniList, est passée |
| En diffusion | Saison dont AniList indique le statut « en cours de diffusion » |
| Ma liste | Ensemble des séries et films auxquels l'utilisateur a donné un statut |

## Règles de gestion V1

La V1 compte 38 règles, numérotées RG-01 à RG-38 et regroupées par module. RG-38, ajoutée en 1.3, se trouve dans le module Compte : les numéros existants ne changent pas.

### Compte

- **RG-01** Un visiteur crée un compte avec un nom d'utilisateur et un mot de passe. Le nom d'utilisateur est unique, fait 3 à 20 caractères et ne contient que des lettres, des chiffres et le tiret bas. L'unicité ne tient pas compte des majuscules : « Amine » et « amine » ne peuvent pas coexister. Les lettres autorisées sont celles de A à Z, sans accent, en majuscule ou en minuscule. Le nom est affiché tel qu'il a été saisi. Une fois le compte créé, l'utilisateur est connecté et arrive sur « Ma liste ». Une inscription refusée affiche, sous le champ concerné, « Le nom d'utilisateur doit faire de 3 à 20 caractères : lettres, chiffres et tiret bas uniquement. » ou « Ce nom d'utilisateur est déjà pris. ».
- **RG-02** Le mot de passe fait au moins 8 caractères et contient au moins une lettre et un chiffre. Il fait au plus 128 caractères. Toute lettre compte, accentuée ou non. Les espaces sont acceptés et conservés, y compris en début et en fin. Un mot de passe refusé affiche, sous le champ, « Le mot de passe doit faire au moins 8 caractères et contenir au moins une lettre et un chiffre. » ou « Le mot de passe ne doit pas dépasser 128 caractères. ».
- **RG-03** En cas d'échec de connexion, le message est « Identifiant ou mot de passe incorrect », sans préciser lequel des deux est faux.
- **RG-04** Toutes les pages sauf l'accueil, l'inscription et la connexion nécessitent d'être connecté. Un visiteur non connecté est redirigé vers la connexion. C'est aussi le cas sur une adresse qui n'existe pas. Après la connexion, l'utilisateur arrive sur la page qu'il avait demandée si elle appartient à l'application, sinon sur « Ma liste » ; il n'est jamais renvoyé vers un autre site. Un utilisateur connecté qui ouvre la connexion ou l'inscription est renvoyé vers « Ma liste ». Sur une adresse qui n'existe pas, il voit « Page introuvable ».
- **RG-05** Un utilisateur ne peut consulter ni modifier les données d'un autre utilisateur. Une tentative affiche « Page introuvable » et ne modifie rien.
- **RG-06** L'utilisateur peut se déconnecter à tout moment. Une session dure 30 jours après la connexion, sans expiration pour inactivité. Après la déconnexion, l'utilisateur arrive sur l'accueil. Si la déconnexion échoue, l'utilisateur reste connecté et voit « Déconnexion impossible : vérifiez votre connexion et réessayez. ».
- **RG-38** Un utilisateur qui saisit son nom d'utilisateur et son mot de passe corrects est connecté. La connexion ne tient pas compte des majuscules du nom d'utilisateur.

### Recherche

- **RG-07** La recherche se fait par nom ou par genre, avec un filtre année optionnel. Le filtre accepte une année de 4 chiffres, de 1900 à l'année en cours plus 5 ; sinon, il affiche « Année invalide. ».
- **RG-08** La recherche par nom porte sur les titres romaji, anglais et natif, et nécessite au moins 2 caractères. Un titre correspond s'il contient le texte saisi, sans tenir compte des majuscules ni des accents (« pokemon » trouve « Pokémon »). Les espaces en début et en fin de saisie ne comptent pas ; une saisie trop courte affiche « Saisissez au moins 2 caractères. ». La saisie fait au plus 100 caractères. Limite connue : seuls les titres renvoyés par la recherche AniList, dans la limite de ses 200 premières fiches, peuvent apparaître ; au-delà, « Page suivante » n'est plus proposée.
- **RG-09** Les résultats affichent une seule entrée par série. Chaque film a sa propre entrée. Une série apparaît dès qu'une de ses fiches correspond à la recherche.
- **RG-10** Chaque résultat affiche le titre, l'image, le type (série ou film) et l'année de début. Le titre affiché est le titre anglais, sinon romaji, sinon natif. Pour une série, le titre, l'image et l'année sont ceux de sa première saison. Une année inconnue s'affiche « Année inconnue ».
- **RG-11** Les résultats sont paginés par 20. Sans résultat, le message « Aucun résultat » s'affiche. Les résultats d'une recherche par nom suivent l'ordre de pertinence d'AniList ; ceux d'une recherche par genre, la popularité décroissante. La pagination propose « Page précédente » et « Page suivante » et indique « Page N », sans nombre total de pages.

### Fiche série

- **RG-12** Une série regroupe les saisons reliées entre elles par une relation suite ou préquelle, ainsi que leurs OAV et spéciaux. Deux saisons reliées par l'intermédiaire d'un film, d'un OAV ou d'un spécial (saison 1 → film → saison 2) font partie de la même série ; le film reste hors de la série (RG-15). Une seule fiche intermédiaire est prise en compte : avec deux fiches intermédiaires ou plus (saison 1 → film 1 → film 2 → saison 2), les saisons forment deux séries. Les relations d'AniList sont reprises telles quelles, même quand elles regroupent des œuvres souvent présentées à part (Naruto et Boruto).
- **RG-13** Une fiche reliée par une relation spin-off forme sa propre série. La fiche série affiche un lien vers elle. Une relation spin-off ne rattache jamais une fiche à une série, même un OAV ou un spécial. Le lien vers un spin-off affiche son titre et son année ; si le spin-off n'est pas la première saison de sa série, il mène à la fiche de cette série.
- **RG-14** La fiche série affiche le titre, l'image, le synopsis, les genres, les saisons puis les OAV et spéciaux par ordre de diffusion, et le statut de l'utilisateur. Les épisodes de chaque saison, OAV ou spécial s'affichent sur cette fiche, où l'utilisateur les coche. Pour une série sans statut, la fiche affiche « Pas dans ma liste ». Les genres affichés sont ceux de toutes les saisons, sans doublon, première saison d'abord ; ceux des OAV et spéciaux ne comptent pas, sauf pour une série formée d'OAV ou de spéciaux (H11). Le synopsis est celui de la première saison.
- **RG-15** Les films reliés à la série ne font pas partie de la série. La fiche série affiche un lien vers chacun d'eux. Le lien vers un film affiche son titre et son année.

### Fiche film

- **RG-16** La fiche film affiche le titre, l'image, le synopsis, les genres, la durée, le statut de l'utilisateur et un lien vers chaque série reliée, s'il y en a. Le lien vers une série affiche le titre et l'année de sa première saison, chaque série une seule fois. Pour un film hors liste, la fiche affiche « Pas dans ma liste ».

### Suivi des épisodes

- **RG-17** Les épisodes de chaque saison, OAV ou spécial sont numérotés de 1 à N.
- **RG-18** L'utilisateur coche ou décoche librement les épisodes, dans n'importe quel ordre.
- **RG-19** Pour une saison en diffusion, seuls les épisodes sortis sont cochables. Les suivants sont affichés mais désactivés. Si AniList ne donne pas le nombre d'épisodes, les épisodes sortis sont déduits du prochain épisode annoncé ; si AniList ne donne ni l'un ni l'autre, aucun épisode n'est affiché. Une saison en diffusion sans prochain épisode annoncé a tous ses épisodes connus cochables. Un épisode annoncé dont l'heure de diffusion est passée compte comme sorti. Quand le nombre d'épisodes est inconnu, la fiche affiche les épisodes sortis puis le prochain épisode annoncé, désactivé. Une saison pas encore diffusée affiche ses épisodes, tous désactivés. Cocher un épisode non sorti est refusé avec le message « Cet épisode n'est pas encore sorti. ».

### Statuts d'une série

- **RG-20** Une série a l'un des statuts suivants : wishlist, en cours, terminé, arrêté. Une série sans statut n'est pas dans ma liste.
- **RG-21** Quand l'utilisateur coche un épisode d'une série sans statut, en wishlist ou arrêtée, la série passe en cours, sauf si RG-22 s'applique. Cela vaut aussi pour un épisode d'OAV ou de spécial. C'est ainsi que l'utilisateur reprend une série arrêtée : aucun bouton « Reprendre » n'est proposé.
- **RG-22** Quand tous les épisodes des saisons de la série sont cochés et qu'aucune de ses saisons n'est en diffusion, la série passe à terminé. Les OAV et spéciaux ne comptent pas. Cette règle l'emporte sur RG-21 : une série sans statut, en wishlist ou arrêtée dont l'utilisateur coche le dernier épisode manquant de ses saisons, alors qu'aucune n'est en diffusion, passe directement à terminé. Pour une série en cours seulement, la condition est aussi réévaluée quand l'utilisateur affiche la fiche de la série ou ma liste, d'après les données AniList en cache : une série dont la dernière saison a terminé sa diffusion passe alors à terminé sans autre action. Une série ne peut pas passer à terminé tant qu'une de ses saisons a un nombre d'épisodes inconnu ou n'est pas encore sortie.
- **RG-23** Quand l'utilisateur décoche un épisode d'une saison d'une série terminée, la série repasse en cours. Décocher un épisode d'OAV ou de spécial ne change pas le statut. Une série en cours reste en cours même si tous ses épisodes sont décochés. Seul le décochage d'un épisode de saison fait quitter le statut terminé : cocher un épisode d'une série terminée, ou l'ajout d'une nouvelle saison par AniList, ne change pas son statut.
- **RG-24** L'utilisateur peut passer manuellement une série en cours à arrêté. Ce choix n'est proposé que pour une série en cours. Une série arrêtée conserve ses épisodes cochés. Une demande d'arrêt d'une série qui n'est pas en cours est refusée avec le message « Seule une série en cours peut être arrêtée. ».
- **RG-25** L'utilisateur peut retirer une série de sa liste après confirmation. Son statut et ses épisodes cochés sont alors supprimés. La confirmation affiche « Retirer « titre » de ma liste ? Son statut et ses épisodes cochés seront supprimés. », avec les boutons « Retirer » et « Annuler ».

### Statuts d'un film

- **RG-26** Un film est en wishlist, vu ou hors liste. L'utilisateur change ce statut manuellement. Passer un film hors liste ne demande pas de confirmation.

### Ma liste

- **RG-27** Ma liste affiche les séries et les films ayant un statut, filtrables par statut. Un filtre sans résultat affiche « Aucun élément ». Ma liste n'est pas paginée. Les filtres proposés sont Tout, Wishlist, En cours, Terminé, Arrêté et Vu : Wishlist concerne les séries et les films, Vu les films seulement, En cours, Terminé et Arrêté les séries seulement. Le filtre choisi figure dans l'adresse de la page ; un filtre inconnu affiche toute la liste. Chaque élément affiche son image, son titre (lien vers sa fiche), son type, son année de début et son statut ; le nombre d'éléments affichés est indiqué au-dessus de la liste. Une liste vide sans filtre affiche « Aucun élément » et un lien « Rechercher un anime ». Un élément dont la fiche a disparu du catalogue AniList (supprimée, ou devenue adulte, H2) n'est plus affiché ; son suivi est conservé et réapparaît si la fiche revient. La fiche d'un élément supprimé du catalogue affiche « Page introuvable ».
- **RG-28** Pour chaque série, ma liste affiche la progression sous la forme « x / y épisodes vus ». Seuls les épisodes des saisons sont comptés, pas ceux des OAV et spéciaux. Pour une saison en diffusion, y compte le nombre total d'épisodes annoncé par AniList ou, s'il est inconnu, le nombre d'épisodes sortis. La progression affichée sur la fiche série suit le même calcul : le prochain épisode annoncé n'est pas compté. Un épisode coché qu'AniList ne compte plus n'est pas compté : x ne dépasse jamais y.
- **RG-29** Ma liste est triée par date de dernière modification, de la plus récente à la plus ancienne. La date de dernière modification d'un élément change quand l'utilisateur l'ajoute à sa liste, coche ou décoche un de ses épisodes, ou change son statut. Un changement de statut automatique (RG-22) ne la modifie pas. Cocher un épisode déjà coché ne change ni l'épisode ni cette date. Deux éléments modifiés au même instant sont affichés séries d'abord, puis par identifiant AniList.

### Wishlist

- **RG-30** L'utilisateur ajoute en wishlist une série sans statut ou un film hors liste, depuis sa fiche ou depuis les résultats de recherche. L'ajout en wishlist d'une série qui a déjà un statut est refusé avec le message « Cette série est déjà dans votre liste. ». Un résultat de recherche déjà dans ma liste affiche « Dans ma liste : statut » à la place du bouton « Ajouter à ma wishlist ».
- **RG-31** La wishlist est la vue de ma liste filtrée sur le statut wishlist. Un lien « Wishlist » dans l'en-tête mène à cette vue, intitulée « Ma wishlist ».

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
- **ENF-02** Toutes les pages sont utilisables sans défilement horizontal pour une largeur d'écran de 360 à 1920 pixels. Sur téléphone, les éléments à toucher (liens de l'en-tête, boutons, filtres, cases d'épisodes, choix du statut d'un film) font au moins 44 pixels de haut.
- **ENF-03** Navigateurs supportés : dernières versions de Chrome, Firefox et Edge sur ordinateur, Chrome sur Android, Safari sur iOS.
- **ENF-04** L'application peut être ajoutée à l'écran d'accueil d'un téléphone (PWA). Installée, l'application s'appelle « Anime tracker » et s'ouvre en plein écran, sans barre d'adresse, sur « Ma liste », ou sur la connexion si l'utilisateur n'est pas connecté. Hors ligne, elle affiche « Vous êtes hors ligne. L'application a besoin d'Internet pour afficher et enregistrer votre suivi. » ; aucune donnée de l'utilisateur n'est gardée sur l'appareil pour être consultée hors ligne. Quand le réseau revient, l'utilisateur retrouve la page demandée.
- **ENF-05** Si AniList ne répond pas ou refuse une requête, l'application affiche les données en cache si elles existent. Sinon, elle affiche « Catalogue momentanément indisponible, réessayez dans une minute ». Les données de l'utilisateur restent consultables. Aucun avertissement n'indique que les données affichées viennent du cache.
- **ENF-06** Les mots de passe sont stockés hachés, jamais en clair.
- **ENF-07** L'application n'est accessible qu'en HTTPS.
- **ENF-08** Après 10 échecs de connexion en 15 minutes depuis une même adresse IP, la connexion est refusée avec le message « Trop de tentatives. Réessayez dans quelques minutes. » jusqu'à la fin de la fenêtre de 15 minutes. Les connexions réussies ne comptent pas. Au-delà de 20 inscriptions en une heure depuis une même adresse IP, l'inscription est refusée avec le même message.

## Hypothèses du PO à challenger

Ces choix ont été faits par le PO sans validation. La QA peut les contester pendant la revue ; ceux qu'on garde deviendront des règles. H4 et H9 ont été abandonnées en 1.3 et H11 a été ajoutée. En 1.4, H5 est intégrée à RG-19 et H10 est reformulée. En 1.6, H1, H6, H7 et H11 sont précisées. En 1.7, H1 exclut la relation spin-off.

| # | Hypothèse | Règles concernées |
| --- | --- | --- |
| H1 | Un OAV ou un spécial est rattaché à une série s'il a une relation AniList, de n'importe quel type sauf spin-off (RG-13), avec l'une de ses saisons, ou avec un OAV ou un spécial déjà rattaché à cette série. S'il est relié à deux séries, il rejoint celle de la saison reliée la plus ancienne. | RG-12 |
| H2 | Les fiches AniList marquées « adulte » sont exclues du catalogue. | RG-07 |
| H3 | Les données AniList sont mises en cache dans la base de l'application et rafraîchies quand elles ont plus de 24 heures. | RG-19, RG-22 |
| H4 | Abandonnée en 1.3 : les OAV et spéciaux ne comptent plus dans le calcul. | RG-22, RG-28 |
| H5 | Intégrée à RG-19 en 1.4 : les épisodes sortis sont déduits du prochain épisode annoncé quand le nombre d'épisodes est inconnu. | RG-17, RG-19 |
| H6 | Le filtre année retient une série si l'une de ses saisons a démarré cette année-là ; un OAV ou un spécial ne suffit pas. Il retient un film d'après son année de début. | RG-07 |
| H7 | La recherche par genre propose la liste fixe des genres AniList, traduits en français, sans « Hentai » (H2). | RG-07 |
| H8 | Les animes sélectionnés pour les suggestions peuvent être pris hors de ma liste, depuis la recherche. | RG-35 |
| H9 | Abandonnée en 1.3 : un film peut être relié à plusieurs séries. | RG-15, RG-16 |
| H10 | L'ajout d'un élément à ma liste n'est jamais refusé à cause du nombre d'éléments qu'elle contient (reformulée en 1.4). | RG-27 |
| H11 | Un OAV ou un spécial qui n'est relié à aucune saison, ni directement ni par d'autres OAV ou spéciaux, forme sa propre série. Ses épisodes comptent alors comme ceux d'une saison. | RG-12, RG-22, RG-28 |

## Historique du document

| Version | Date | Auteur | Changement |
| --- | --- | --- | --- |
| 1.10 | 27 décembre 2026 | PO | Réponses aux questions du dev sur la PWA, la déconnexion et les navigateurs (Q-37 à Q-40) et suite de Q-36 : RG-06 (échec de la déconnexion), RG-27 (fiche supprimée), ENF-02 (taille des éléments à toucher), ENF-04 (application installée, hors ligne) |
| 1.9 | 27 décembre 2026 | PO | Réponses aux questions du dev sur ma liste (Q-32 à Q-36) : RG-27 (filtres, contenu d'un élément, liste vide, fiche disparue), RG-28 (épisode en trop), RG-29 (égalité de dates), RG-30 (résultat déjà dans ma liste), RG-31 (accès à la wishlist) |
| 1.8 | 27 décembre 2026 | PO | Réponses aux questions du dev sur le suivi des épisodes et des statuts (Q-24 à Q-31) : RG-19 (cas de diffusion, refus), RG-21 (OAV, reprise d'une série arrêtée), RG-22 (réévaluation des séries en cours à l'affichage, saisons inconnues ou à venir), RG-23 (série terminée), RG-24, RG-25, RG-26, RG-29 et RG-30 (messages, confirmations, double envoi), RG-28 (progression de la fiche) |
| 1.7 | 27 décembre 2026 | PO | Réponses aux questions du dev sur les fiches (Q-18 à Q-23) et suite de Q-14 : RG-08 (200 fiches au plus), RG-12 (une seule fiche intermédiaire, relations AniList reprises telles quelles), RG-13 (spin-off, libellé des liens), RG-14 (genres, synopsis), RG-15 et RG-16 (libellé des liens), RG-16 (film hors liste) ; H1 exclut le spin-off |
| 1.6 | 27 décembre 2026 | PO | Réponses aux questions du dev sur la recherche et les fiches (Q-08 à Q-17 de `questions-dev.md`) : glossaire (saison, série), RG-07 (années acceptées), RG-08 (accents, espaces, message, longueur maximale, limite connue), RG-09 (série trouvée par une de ses fiches), RG-10 (titre affiché, année inconnue), RG-11 (ordre, pagination), RG-12 (saisons reliées par un film ou un OAV), ENF-05 (pas d'avertissement) ; H1, H6, H7 et H11 précisées |
| 1.5 | 27 décembre 2026 | PO | Réponses aux questions du dev sur le compte (Q-01 à Q-07 de `questions-dev.md`) : RG-01 (majuscules, lettres, après l'inscription, messages), RG-02 (128 caractères, lettres, espaces, messages), RG-04 (adresse inconnue, page après connexion, utilisateur connecté), RG-06 (durée de session, après la déconnexion), RG-38 (majuscules) ; ajout d'ENF-08 (limite de tentatives) |
| 1.4 | 27 décembre 2026 | PO | Réponses aux questions de la QA sur les critères d'acceptation : RG-05 (accès refusé), RG-21 (renvoi à RG-22), RG-14 (série sans statut), RG-19 (nombre d'épisodes inconnu), RG-22 (priorité sur RG-21, réévaluation automatique), RG-23 (OAV et décochage complet), RG-24 (arrêt), RG-27 (filtre vide, pas de pagination), RG-28 (saison en diffusion), RG-29 (date de dernière modification) ; H5 intégrée à RG-19, H10 reformulée |
| 1.3 | 21 décembre 2026 | PO | Suite à la revue QA : ajout de RG-38 (connexion) ; RG-08 (correspondance des titres), RG-14 (épisodes sur la fiche), RG-16 (plusieurs séries reliées), RG-21 (reprise d'une série arrêtée), RG-22, RG-23 et RG-28 (OAV et spéciaux exclus du calcul) ; H4 et H9 abandonnées, H11 ajoutée |
| 1.2 | 12 novembre 2026 | PO | Ajout des exigences non fonctionnelles ENF-01 à ENF-07 (usage mobile, hébergement, indisponibilité d'AniList) ; H3 : cache en base |
| 1.1 | 12 novembre 2026 | PO | Réécriture après perte de la 1.0, nouvelle numérotation des RG et des hypothèses |
| 1.0 | novembre 2026 | PO | Première version (perdue) |
