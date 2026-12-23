# Périmètre de l'app minimale — Gestionnaire de suivi d'animes

14 déc. 2026 · @Amine

## En bref

L'app minimale couvre le cœur du produit : un compte, le catalogue AniList, une liste perso et le suivi des statuts. C'est le plus petit ensemble qu'on peut coder, déployer et recetter de bout en bout.

- Elle reprend une partie de l'expression de besoin V1.3 (dans `docs/`), qui reste l'oracle de la recette.
- Le reste de la V1 (favoris, suggestions) vient juste après, avec sa propre recette.
- Les notes sont exclues, conformément à la spec V1.2 (voir la dernière section).

## Dans le périmètre

Six modules, soit 32 des 38 règles de la V1.3, plus toutes les exigences non fonctionnelles.

| Module | Ce que l'utilisateur peut faire | Règles |
| --- | --- | --- |
| Compte | Créer un compte, se connecter, se déconnecter | RG-01 à RG-06, RG-38 |
| Catalogue | Chercher un anime par nom ou genre, avec filtre année | RG-07 à RG-11 |
| Fiches | Consulter une fiche série (saisons regroupées) ou une fiche film | RG-12 à RG-16 |
| Suivi des épisodes | Cocher et décocher les épisodes vus | RG-17 à RG-19 |
| Statuts | Wishlist, en cours, terminé, arrêté pour une série ; wishlist, vu pour un film | RG-20 à RG-26 |
| Liste perso | Voir sa liste, la filtrer par statut, voir sa wishlist | RG-27 à RG-31 |

Les exigences ENF-01 à ENF-07 s'appliquent dès l'app minimale : utilisation sur téléphone et sur PC, HTTPS, mots de passe hachés, comportement si AniList est indisponible.

## Reporté

Ces fonctions sortent de l'app minimale. Elles ne bloquent pas le parcours principal et ont chacune leur logique à tester à part.

| Fonction | Règles | Version |
| --- | --- | --- |
| Favoris (10 maximum) | RG-32 à RG-34 | V1, juste après l'app minimale |
| Suggestions par tags | RG-35 à RG-37 | V1, juste après l'app minimale |
| Amis et visibilité des listes | — | V2 |
| Annonces des suites | — | V3 |

## Décision : pas de notes

Le 14 décembre 2026, on a choisi l'option A : la notation est retirée de l'app minimale et de la V1. La spec V1.2 la classait déjà hors périmètre, elle reste donc inchangée.

La notation pourra être proposée plus tard comme une nouvelle fonction, avec ses propres règles.
