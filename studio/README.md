# Game Data Studio

Nouveau socle isolé pendant la migration de l'éditeur existant.

## Couches

- `src/domain` : métier pur, sans dépendance externe.
- `src/application` : cas d'usage et ports, dépend du domaine.
- `src/infrastructure` : adaptateurs, dépend de l'application et du domaine.
- `src/presentation` : modèles de vue et contrôleurs sans React.
- `apps/web-react` : adaptateur React et composition des couches.

## Traductions

Consulter le [guide des traductions](../data/locales/README.md) pour corriger un texte, ajouter une langue, confier un lot à un agent et préparer un export. Le [catalogue de travail](store/localization/) est organisé par domaine et par langue. L’enregistrement dans le Studio conserve les brouillons séparément des fichiers distribués.

## Commandes

```bash
npm install
npm run dev
npm run build
```

## Simuler des parties

Ouvrir **Statistiques → Simulations** dans le Studio local. Les choix proviennent du serveur de jeu configuré avec `GAME_STATS_SERVER_URL` (par défaut `http://localhost:3000`). Le catalogue de travail reste séparé. Si le serveur exige `SBA_SIMULATION_TOKEN`, définir la même variable dans l’environnement de Vite avant son démarrage. Le proxy local transmet le jeton au serveur.

1. Choisir le bot et le commandant de chaque participant. Le Studio propose V4 et V5 avec Safari si le serveur les fournit. Les deux côtés peuvent être identiques.
2. Régler le nombre total de parties (1 à 100), la grille, la graine et le temps de calcul commun (100 à 10 000 ms par bot et par tour). Avec inversion, un nombre pair donne une revanche à chaque partie.
3. Vérifier la disponibilité de MongoDB avant de cliquer sur **Démarrer la campagne**. Le serveur exécute les parties sans Unity. Revenir dans **Simulations** pour suivre la campagne ou en demander l’arrêt.
4. Utiliser **Voir les parties** ou **Comparer cette campagne** pour retrouver son historique par identifiant. Le bilan en direct compte les interruptions à part.

Dans **Comparaison IA**, renseigner les identifiants des deux commandants pour comparer des armées précises (par exemple `Safari`, `Erwan` ou `12` pour Aegis). Avec deux bots différents, vider les deux champs permet de regrouper toutes les armées. Pour deux couples bot-commandant identiques, la comparaison distingue A et B dans une campagne et les sièges J1 et J2 sans filtre de campagne.

## Consulter les bilans analytiques

Dans **Statistiques → Bilans analytiques**, choisir une source et une période UTC (début inclus, fin exclue, 31 jours maximum). Pour les parties, la date de fin détermine la période. Cliquer sur **Rechercher les versions**, puis sélectionner les versions des règles et du catalogue réellement chargées par le serveur. La sélection reste indépendante du catalogue de travail du Studio.

- **Duels humains en ligne** ouvre les confrontations. Les mesures de rythme, d’équilibrage et de qualité portent sur les combats vérifiés hors miroirs.
- **Campagne de bots** exige l’identifiant exact de simulation avant la recherche des versions. La vue **Bots** compare les résultats par paire de manches avec inversion des sièges. Les identités A et B restent fixes. Les manches isolées restent à part. Les autres vues de cette campagne incluent les combats entre commandants identiques.
- **Parcours client** utilise la date de réception des observations. Cliquer sur **Charger les parcours** puis filtrer les lignes par catégorie. Les totaux restent ceux de la période. Un envoi différé peut changer de période. Une tentative peut apparaître à plusieurs étapes et reste incomplète si son début ou sa fin manque. Les erreurs et les observations de disponibilité ne constituent pas des parcours. Les chiffres décrivent uniquement les messages reçus.

### Confrontations

Le tableau compte les combats terminés et vérifiés, hors miroirs. A et B suivent l’ordre des identifiants des commandants, indépendamment du siège. Le taux décisif divise les victoires par les décisions, le taux global par tous les combats du tableau. Une division sans dénominateur disponible affiche « Indisponible ». Le jeu fictif de recette donne 55 % sur 100 décisions et 45,8 % sur 120 combats pour le premier commandant de la première paire.

Le serveur dédoublonne les faits et les rapproche de `gameResults` par partie. Le panneau de contrôle compare les deux bilans agrégés sur les ouvertures hors miroirs de la version sélectionnée, interruptions comprises. Un écart par partie reste signalé même si les totaux se compensent. Le compteur des anciens bilans seuls couvre la période sans attribution de version. Les doublons, pertes et écritures en attente concernent toutes les sources depuis le démarrage du serveur.

### Comprendre les mesures

- **Rythme** présente la durée brute, absences incluses, et la durée active quand les suspensions sont connues sur tous les tours. La cible de 25 min concerne les duels humains. La fenêtre commune compte une fois par tour. Les expirations se rapportent aux décisions individuelles chronométrées. Les contrôles de SP distinguent écarts et versements multiples.
- **Équilibrage** ventile les paires par siège, grille initiale et niveaux. Retrouver la confrontation globale en additionnant les effectifs avant de calculer les taux. Le recrutement rapporte les tours avec utilisation aux tours éligibles de chaque siège. L’influence suffisante est comptée séparément. La ventilation des gains et dépenses par cause permet de distinguer les SP de clôture des autres gains. Une association avec la victoire ne démontre aucun effet causal.
- **Qualité** exige au moins une observation valide par partie pour compter une source. Une couverture de 100 % peut coexister avec des lacunes de séquence. Les reprises confirmées se rapportent aux épisodes d’absence éligibles.

Les trois vues utilisent le même instantané. Le bouton **Actualiser** recharge les mesures de la sélection. La date de calcul, la version de la formule et le format figurent dans chaque bilan. Une réponse incompatible ou trop volumineuse ne donne aucun résultat partiel. En cas d’erreur 503, réduire la période ou vérifier la disponibilité du stockage.

### Contrat privé et recette hors ligne

Le middleware Vite de développement accepte seulement les lectures locales `GET /api/analytics/v1/` des ressources suivantes. Toutes demandent `fromInclusive` et `toExclusive`.

| Ressource | Filtres supplémentaires |
|---|---|
| `versions` | `campaignId` uniquement pour une simulation |
| `confrontations` | `rulesetVersion` et `catalogVersion`, duels humains uniquement |
| `insights` | Les deux versions et, pour une simulation, `campaignId` |
| `journeys` | Aucun |

Le proxy utilise l’origine locale `GAME_STATS_SERVER_URL` (par défaut `http://localhost:3000`). Si le serveur exige `SBA_ANALYTICS_TOKEN`, définir la même variable côté Vite, sans préfixe `VITE_`. Le navigateur ne reçoit aucun jeton. L’accès analytique reste séparé des routes `/api/game-stats`. Aucune action de publication ni de simulation dans ce panneau.

Exécuter `npm test -- tests/integration/Analytics` dans `studio/`. Les [exemples fictifs](tests/fixtures/analytics/) permettent de vérifier sans serveur la navigation, le proxy, les contrôles de cohérence et le rendu. Le bilan de 360 duels donne 300 durées sur 350 dans la plage cible, soit 85,7 %, et 100 expirations sur 1 950 décisions, soit 5,1 %. Seul le fichier fictif `confrontations.v1.exemple.json` représente le format du pilote pour les créateurs. Les autres exemples décrivent les lectures privées du Studio.
