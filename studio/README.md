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
