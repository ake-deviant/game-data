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

## Vérifier les duels humains en ligne

Dans **Statistiques → Bilan des duels**, choisir les dates de fin en UTC (début inclus, fin exclue, 31 jours maximum). Cliquer sur **Rechercher les versions**, puis sélectionner une paire règles/catalogue. La sélection porte sur les versions enregistrées par le serveur. Elle reste indépendante du catalogue de travail du Studio et de l’historique des bots.

Le tableau compte les combats terminés et vérifiés, hors miroirs. A et B suivent l’ordre des identifiants des commandants, indépendamment du siège. Le taux décisif divise les victoires par les décisions, le taux global par tous les combats du tableau. Une division sans dénominateur disponible affiche « Indisponible ». Le jeu fictif de recette donne 55 % sur 100 décisions et 45,8 % sur 120 combats pour le premier commandant de la première paire.

Le serveur dédoublonne les faits et les rapproche de `gameResults` par partie. Le panneau de contrôle compare les deux bilans agrégés sur les ouvertures hors miroirs de la version sélectionnée, interruptions comprises. Un écart par partie reste signalé même si les totaux se compensent. Le compteur des anciens bilans seuls couvre la période sans attribution de version. Les doublons, pertes et écritures en attente concernent toutes les sources depuis le démarrage du serveur.

Le middleware Vite de développement accepte uniquement les lectures locales `GET /api/analytics/v1/versions` et `GET /api/analytics/v1/confrontations`. Il utilise l’origine locale `GAME_STATS_SERVER_URL` (par défaut `http://localhost:3000`). Si le serveur exige `SBA_ANALYTICS_TOKEN`, définir la même variable côté Vite, sans préfixe `VITE_`. Le navigateur ne reçoit aucun jeton. L’accès analytique reste séparé des routes `/api/game-stats`. Aucune action de publication ni de simulation dans ce panneau.

Pour rejouer les contrôles avec réponses synthétiques, exécuter `npm test -- tests/integration/AnalyticsStudio.test.ts tests/integration/AnalyticsProxy.test.ts` dans `studio/`. Aucune base ni aucun serveur de jeu ne sont nécessaires.
