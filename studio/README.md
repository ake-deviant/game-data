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

## Se repérer dans le Studio

La barre latérale regroupe les huit modules. Les onglets en haut de page changent de tâche. Dans une fiche, les sections permettent d’examiner un sujet à la fois. Changer de section conserve la saisie en cours. Enregistrez avant de quitter le module ou de changer d’élément.

- **Statistiques → Parties** présente la dernière partie de bots et jusqu’à quatre autres parties récentes. **Voir tout l’historique** donne accès aux filtres et à la pagination. Chaque ligne ouvre un bilan.
- **Commandants**, **Pions** et **Compétences** donnent accès aux fiches. La proposition en production se prépare séparément depuis **Commandants**.
- **Grilles → Éditeur** ouvre le choix de l’armée. Passez par **Grilles enregistrées** pour retrouver une composition existante.
- **Puzzles** regroupe les titres et les objectifs. **Traductions** permet la révision par langue et par domaine. **Audio** sépare la préparation des répliques des crédits.

### Lire les noms dans Parties

Le trophée désigne le vainqueur enregistré. Le nom du bot, par exemple `heuristic-v4`, figure au-dessus du commandant. Si les deux bots et leurs commandants sont identiques, « Joueur 1 » et « Joueur 2 » permettent de les distinguer dans ce duel.

Pour les humains, l’accueil, l’historique et le bilan affichent le pseudo privé quand la partie est terminée ou interrompue. « Joueur 1 » ou « Joueur 2 » reste visible si le pseudo manque, ressemble à un identifiant technique ou ne peut pas être attribué avec certitude.

Le Studio local regroupe les parties closes visibles avec des humains dans une lecture de `GET /api/studio-participants`. Le bilan interroge cette route pour la seule fiche ouverte. Le proxy Vite interroge uniquement la route locale `GET /api/replays/participants` en version 1. Le rapprochement utilise la partie et le joueur ensemble. Les pseudos restent en mémoire pour la page ou la fiche affichée. La liste reste consultable avec un serveur plus ancien ou sans archive.

## Simuler des parties

Ouvrir **Statistiques → Simulations** dans le Studio local. Les simulations passent par le serveur Docker configuré avec `SIMULATION_SERVER_URL` (par défaut `http://127.0.0.1:3001`). Les lectures de parties utilisent `GAME_STATS_SERVER_URL` (par défaut `http://localhost:3000`) et restent accessibles même si Docker est arrêté. Le catalogue de travail reste séparé. Définir `SBA_SIMULATION_TOKEN` dans l’environnement de Vite avant son démarrage ; sans ce jeton, les simulations renvoient une erreur claire dans l’interface. Le proxy local transmet le jeton uniquement vers Docker et ne l’expose jamais au navigateur.

1. Choisir le bot et le commandant de chaque participant. Le Studio propose V4 et V5 avec Safari si le serveur les fournit. Les deux participants peuvent utiliser le même bot et le même commandant.
2. Régler le nombre total de parties (1 à 300), la grille et le temps de calcul commun (100 à 10 000 ms par bot et par tour). En mode « Grilles identiques », la grille change à chaque partie.
3. Vérifier la disponibilité de MongoDB avant de cliquer sur **Démarrer la campagne**. Le serveur exécute les parties sans Unity. Revenir dans **Simulations** pour suivre la campagne ou en demander l’arrêt.
4. Cliquer sur **Voir le duel** ou **Voir le dernier duel** dans **Simulations** pour ouvrir la dernière partie. Pour une série, **Voir les parties** donne accès à chaque bilan. **Comparer cette campagne** regroupe les résultats des deux participants, avec les interruptions à part.

Après réouverture, **Statistiques → Parties → Dernière partie de bots** retrouve le dernier duel enregistré même si le serveur ne connaît plus la simulation en mémoire. Le filtre **Campagne de bots** utilise la date locale et les adversaires. **Charger les campagnes plus anciennes** parcourt l’historique par lots de 100 parties.

Dans **Comparaison IA**, choisir une campagne ou utiliser les suggestions issues des campagnes chargées. Renseigner les identifiants des deux commandants pour comparer des armées précises (par exemple `Safari`, `Erwan` ou `12` pour Aegis). Avec deux bots différents, vider les deux champs permet de regrouper toutes les armées. Si le bot et le commandant sont identiques, le Studio affiche les totaux et les duels. Choisir une campagne permet alors de distinguer les résultats des participants A et B.

### Lire le déroulé d’un duel

Toute partie terminée ou interrompue peut afficher son bilan, avec ou sans campagne. Le résumé conserve le score et distingue une fin par déconnexion d’une interruption sans vainqueur. **Retour** ou Échap retrouve la liste et ses filtres. Le Studio ne demande ni mesures privées ni pseudos pendant la partie.

Le curseur démarre sur la plus forte perte nette de PV observée ou, à défaut, sur le dernier tour. **Tours clés** regroupe les événements d’un même tour. Cliquer sur un repère ou sur la première perte de PV observée dans la fiche d’un joueur déplace le curseur. Le dernier changement de leader désigne une inversion stricte de l’avantage en PV entre deux fins de tours consécutives, sans égalité intermédiaire. Les repères ne déterminent pas la cause du résultat.

La comparaison affiche par défaut les chiffres de la partie entière. Choisir **Tour N** pour lire uniquement le tour sélectionné. Chaque colonne correspond à un joueur. Un tiret indique une valeur indisponible. Les sommes et maxima partiels précisent combien de tours ils couvrent. Le graphique laisse des espaces quand les PV manquent et suit le curseur par fenêtres de 100 tours au maximum.

Quand le serveur les fournit, la source du tour et l’observation de l’attaque de fin de tour figurent sous le curseur. Une attaque non observée ne suffit pas à conclure que le tour a été interrompu. Sans mesure exploitable, le résumé reste disponible.

- **Combat** présente les dégâts bruts, excédent éventuel compris. La plus longue cascade compte les étapes contenant au moins un match, y compris l’étape initiale si elle en contient.
- **Pions** additionne les poses d’officiers et de généraux pour compter les pions d’élite mobilisés. Les déplacements ordinaires sont exclus.
- **Ressources** distingue les SP gagnés et dépensés du seuil d’IP atteint en fin de tour. Pour la partie entière, seuls les IP du dernier tour sont affichés. Un serveur qui fournit uniquement les gains d’IP laisse ce seuil inconnu.
- **Compétences** distingue les activations du Commander qui dirige l’armée, celles des pions d’élite et les déclenchements.

Le proxy analytique privé lit `GET /api/analytics/v1/duels/:gameId` sans filtre. Si le serveur ne connaît pas cette route, le Studio peut montrer **Deux bots réunis** uniquement pour une campagne avec ce seul combat, une seule version et un seul résultat vérifié. Les mesures de recrutement comptent les tours éligibles avec au moins une utilisation, pour chaque bot. Le Studio ne reconstitue aucun tour à partir des totaux.

## Consulter les bilans analytiques

Dans **Statistiques → Bilans analytiques**, choisir une source. Les campagnes se chargent automatiquement. Pour les autres sources, choisir une période UTC (début inclus, fin exclue, 31 jours maximum). Pour les duels humains, cliquer sur **Rechercher les versions**, puis sélectionner les versions des règles et du catalogue chargées par le serveur. Si une seule version est disponible, choisir **Afficher le bilan**. **Modifier les filtres** redonne accès à la période et aux versions. La sélection reste indépendante du catalogue de travail du Studio.

- **Duels humains en ligne** ouvre les confrontations. Les mesures de rythme, d’équilibrage et de qualité portent sur les combats vérifiés hors miroirs.
- **Campagne de bots** présente les séries par date et adversaires. La sélection déduit la période des fins de parties et charge la première version disponible. Si plusieurs versions existent, elles se consultent séparément. Une partie isolée reste accessible via **Voir le duel**. Les autres vues incluent les combats entre commandants identiques.
- **Parcours client** utilise la date de réception des observations. Cliquer sur **Charger les parcours** puis filtrer les lignes par catégorie. Les totaux restent ceux de la période. Un envoi différé peut changer de période. Une tentative peut apparaître à plusieurs étapes et reste incomplète si son début ou sa fin manque. Les erreurs et les observations de disponibilité ne constituent pas des parcours. Les chiffres décrivent uniquement les messages reçus.

### Confrontations

Chaque ligne se déplie pour afficher les décisions et les taux incluant les nuls. Le tableau compte les combats terminés et vérifiés, hors miroirs. A et B suivent l’ordre des identifiants des commandants. Le taux décisif divise les victoires par les décisions, le taux global par tous les combats du tableau. Une division sans dénominateur disponible affiche « Indisponible ». Le jeu fictif de recette donne 55 % sur 100 décisions et 45,8 % sur 120 combats pour le premier commandant de la première paire.

Le serveur dédoublonne les faits et les rapproche de `gameResults` par partie. Le panneau de contrôle compare les deux bilans agrégés sur les ouvertures hors miroirs de la version sélectionnée, interruptions comprises. Un écart par partie reste signalé même si les totaux se compensent. Le compteur des anciens bilans seuls couvre la période sans attribution de version. Les doublons, pertes et écritures en attente concernent toutes les sources depuis le démarrage du serveur.

### Comprendre les mesures

- **Rythme** présente la durée brute, absences incluses, et la durée active quand les suspensions sont connues sur tous les tours. La cible de 25 min concerne les duels humains. La fenêtre commune compte une fois par tour. Les expirations se rapportent aux décisions individuelles chronométrées. Les contrôles de SP distinguent écarts et versements multiples.
- **Équilibrage** regroupe les combats par commandants, grille initiale et niveaux avant de calculer les taux. Les duels avec le même commandant présentent les effectifs, les décisions et les nuls. Le recrutement rapporte les tours avec utilisation aux tours éligibles comptés pour chaque joueur. L’influence suffisante est comptée séparément. La ventilation des gains et dépenses par cause permet de distinguer les SP de clôture des autres gains. Une association avec la victoire ne démontre aucun effet causal.
- **Qualité** exige au moins une observation valide par partie pour compter une source. Une couverture de 100 % peut coexister avec des lacunes de séquence. Les reprises confirmées se rapportent aux épisodes d’absence éligibles.

Les trois vues utilisent le même instantané. Le bouton **Actualiser** recharge les mesures de la sélection. La date de calcul, la version de la formule et le format figurent dans chaque bilan. Une réponse incompatible ou trop volumineuse ne donne aucun résultat partiel. En cas d’erreur 503, réduire la période ou vérifier la disponibilité du stockage.

### Contrat privé et recette hors ligne

Le middleware Vite de développement accepte seulement les lectures locales `GET /api/analytics/v1/`. En complément du détail individuel décrit ci-dessus, les ressources suivantes demandent `fromInclusive` et `toExclusive`.

| Ressource | Filtres supplémentaires |
|---|---|
| `versions` | `campaignId` uniquement pour une simulation |
| `confrontations` | `rulesetVersion` et `catalogVersion`, duels humains uniquement |
| `insights` | Les deux versions et, pour une simulation, `campaignId` |
| `journeys` | Aucun |

Le proxy utilise l’origine locale `GAME_STATS_SERVER_URL` (par défaut `http://localhost:3000`). Si le serveur exige `SBA_ANALYTICS_TOKEN`, définir la même variable côté Vite, sans préfixe `VITE_`. Le navigateur ne reçoit aucun jeton. L’accès analytique reste séparé des routes `/api/game-stats`. Aucune action de publication ni de simulation dans ce panneau.

Exécuter `npm test -- tests/integration/Analytics` dans `studio/`. Les [exemples fictifs](tests/fixtures/analytics/) permettent de vérifier sans serveur la navigation, le proxy, les contrôles de cohérence et le rendu. Le bilan de 360 duels donne 300 durées sur 350 dans la plage cible, soit 85,7 %, et 100 expirations sur 1 950 décisions, soit 5,1 %. Seul le fichier fictif `confrontations.v1.exemple.json` représente le format du pilote pour les créateurs. Les autres exemples décrivent les lectures privées du Studio.
