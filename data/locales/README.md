# Traduire le jeu dans Game Data Studio

L’anglais (`en`) est la référence et la langue par défaut du nouveau catalogue. Le français (`fr`) est la première traduction. Le Studio ouvre le français pour permettre de le relire à côté de l’anglais.

Le [catalogue de travail](../../studio/store/localization/) est séparé des fichiers distribués au jeu. Depuis la version 1.0.62, le paquet contient un manifeste et les dictionnaires anglais et français. Le premier export comprend les 344 textes par langue encore à relire. Le statut de relecture reste dans le Studio. Un enregistrement local ne déclenche aucune publication.

## Corriger un texte

Depuis la racine de `3.game-data`, utiliser Node.js 24 et lancer le Studio.

```sh
npm ci --prefix studio
npm run dev --prefix studio
```

1. Ouvrir **Traductions**, puis choisir la langue de travail. La recherche porte sur les clés, les contextes et les textes dans toutes les langues.
2. Choisir un domaine et un état. **Textes vides** affiche les manques de toutes les langues. Pour une seule langue, la sélectionner puis utiliser **Vides**. **À relire** inclut les propositions déjà renseignées.
3. Sélectionner une ligne et modifier le texte dans l’éditeur. Pour un modèle, tester le rendu avec des valeurs d’exemple. Une saisie manuelle dans une langue cible active **Protéger des imports**.
4. Cocher **Validé** après relecture. Enregistrer avec **Ctrl + Entrée**, ou **Ctrl + Maj + Entrée** pour passer à la suite. Chaque langue a sa propre validation. Une correction de l’anglais remet les traductions en relecture et conserve les protections.

Le pourcentage indique les textes renseignés. Le compteur **Validés** mesure séparément les relectures terminées. En cas de conflit entre onglets, copier sa saisie puis recharger avant de reprendre. Utiliser une seule instance du Studio sur un même dossier. Passer par l’éditeur ou par un lot pour préserver les versions et les protections.

## Traduire depuis une fiche

Le bouton **Traductions** ouvre l’éditeur au-dessus de la fiche. Choisir le champ, puis la langue cible. L’anglais reste visible pour comparaison. Le changement de champ, de langue ou la fermeture demande confirmation si la traduction a été modifiée. Enregistrer une traduction conserve les réglages de la fiche en cours et laisse les fichiers du jeu intacts.

| Module | Clés et comportement |
| --- | --- |
| **Commandants** | Enregistrer la fiche pour créer `commanders.<id>.name`. Une description renseignée crée aussi `commanders.<id>.description`. Les valeurs historiques vides et « aucune » sont ignorées. Dans **Modifier**, le bouton apparaît à côté du sélecteur. |
| **Pions** | Chaque pion enregistré possède `pawns.<rôle>.<id>.name`, y compris quand son nom est vide. Les rôles sont `soldier`, `officer` et `commander`. Utiliser le bouton du panneau **Identité** ou du message de confirmation. |
| **Compétences** | Le bouton regroupe le nom, la description et les descriptions de niveau distinctes. Les champs `displayNameKey`, `descriptionKey` et `descriptionParams` de la définition font autorité. **Préparer les textes d’une compétence** crée ensemble `skills.<id>.name` et `skills.<id>.description` à partir de l’identifiant. Cette action prépare la traduction avant l’ajout de la définition du jeu. |
| **Puzzles** | Les onglets séparent les titres, les objectifs partagés et les autres textes. **Ajouter un titre ou un objectif** génère `puzzles.<id>.name` ou `puzzles.objectives.<id>`. Les règles et les références des puzzles restent côté serveur. Un objectif partagé peut concerner plusieurs puzzles. |

Le Studio crée les clés manquantes à l’enregistrement d’une fiche. Il vérifie aussi les références lors de la lecture du catalogue et de la préparation de l’export. Le texte de la fiche sert de contexte. Les nouvelles cellules sans traduction restent vides tant que la langue du texte n’est pas précisée. Pour un modèle, saisir les variables dans l’anglais dès sa création.

Changer un libellé conserve ses traductions. Renommer l’identifiant d’un pion depuis sa fiche copie les textes vers la nouvelle clé si elle est libre et conserve l’ancienne clé. Si la destination existe, son contenu est préservé. Les identifiants techniques simples sont conservés tels quels. Pour les noms de clés comportant un identifiant spécial, copier la clé affichée par le Studio. Ne pas modifier les identifiants à la main dans les fichiers.

## Ajouter une langue avec un agent

1. Cliquer sur **Ajouter une langue**. Saisir le code et le nom dans la langue concernée, par exemple `es` et `Español`, ou `pt-BR` et `Português (Brasil)`. Le Studio crée un fichier par groupe avec toutes les valeurs vides.
2. Ouvrir **Lot agent**, choisir la langue, le domaine ou tous les domaines, puis **Textes vides uniquement** pour compléter une langue. Pour réviser les brouillons, sélectionner **Vides et à relire**. Les textes protégés, validés ou sans anglais exploitable sont exclus.
3. Télécharger le JSON et le confier à l’agent avec la consigne suivante.

> Traduis les textes du jeu vers la langue indiquée par `language`. Pour chaque proposition, lis `english`, `context` et `previous`. Renseigne uniquement `value`. Garde un style naturel et concis pour un jeu de stratégie. Utilise le même terme pour un même concept. Conserve les noms propres, les clés, les versions et chaque variable entre accolades. Tu peux déplacer les variables pour respecter la syntaxe. Si le sens est ambigu, retire la ligne et signale sa clé séparément. Rends le fichier JSON UTF-8 complet sans Markdown.

4. Importer le fichier dans **Lot agent** pour la même langue. Comparer les propositions avec les textes précédents, décocher les modifications inutiles, puis cliquer sur **Importer en relecture**. Les filtres d’export ne limitent pas la lecture du fichier importé.
5. Relire le filtre **Agent** et valider les textes retenus. Les doublons, les clés inconnues, les variables incorrectes et les versions périmées sont bloqués. Pour reprendre après une correction, exporter un lot neuf. L’anglais se modifie manuellement.

## Groupes et clés

**Nouvelle clé** demande un domaine, une clé complète, un contexte et une référence anglaise. Préférer une clé stable liée au sens, par exemple `menu.localGame`. Conserver cette clé quand on reformule le texte. Pour un modèle, indiquer dès la création toutes ses variables dans le texte anglais. Une clé créée vide n’a aucun paramètre.

| Groupe | Usage | Clés après raccordement des fiches |
| --- | --- | ---: |
| `menu` | Menus et pause | 8 |
| `settings` | Options et règles de partie | 12 |
| `controls` | Touches, manettes, aide aux commandes | 55 |
| `audio` | Musique et effets sonores | 21 |
| `multiplayer` | Connexion, salon et recherche de partie | 14 |
| `commanders` | Noms, descriptions, sélection et statistiques des commandants | 26 |
| `pawns` | Noms des généraux, officiers et soldats | 50 |
| `skills` | Compétences, descriptions et niveaux | 43 |
| `tactical` | Panneau tactique, charges et coûts | 7 |
| `hud` | Ressources et affichage en jeu | 17 |
| `phases` | Tours, étapes et compte à rebours | 39 |
| `combat` | Combos et liaisons | 9 |
| `puzzles` | Noms, objectifs et progression | 23 |
| `results` | Issue de la partie | 3 |
| `errors` | Erreurs compréhensibles par le joueur | 8 |
| `common` | Actions et états partagés | 9 |

Le [relevé initial](../../studio/store/localization/inventory.csv) relie les 312 lignes de l’inventaire du 21 décembre 2026, soit 415 occurrences, à 268 clés. Les variantes de casse, de mise en forme et certains libellés identiques sont regroupés. Les 42 clés historiques de compétences sont conservées en plus, soit 310 clés au démarrage. Le raccordement des fiches ajoute les 29 noms de pion manquants et 5 textes de commandant, soit 344 clés au total. Sept pions sans nom exploitable ont reçu une proposition descriptive fondée sur leur rôle, leur couleur et leur type d’attaque. Chaque texte initial est à relire. Le relevé est un instantané pour le futur raccordement des écrans et du serveur.

Les huit erreurs couvrent les écrans identifiés, par exemple `errors.loadPuzzles`. Les 42 codes métier potentiellement visibles restent à examiner séparément. Ajouter une clé uniquement lorsqu’un message est destiné au joueur. Les détails d’exception, traces, identifiants techniques, pseudos et données saisies par les joueurs restent hors des traductions.

### Fichiers de travail

Sous [studio/store/localization](../../studio/store/localization/), le premier segment de la clé détermine le fichier.

| Chemin | Contenu |
| --- | --- |
| [languages.json](../../studio/store/localization/languages.json) | Révision du catalogue, langue par défaut et langues de travail |
| [registry/menu.json](../../studio/store/localization/registry/menu.json) | Contexte, variables attendues et états par langue |
| [en/menu.json](../../studio/store/localization/en/menu.json) | Références anglaises du menu |
| [fr/menu.json](../../studio/store/localization/fr/menu.json) | Valeurs françaises du menu |

Une valeur vide représente une traduction manquante. Sans état explicite dans `states`, un texte initial renseigné est en version 1, non validé et non protégé. Une cellule jamais renseignée est en version 0. Le Studio enregistre la provenance, la validation, la protection et la version des changements dans le registre. Les clés des compétences référencées par `data/skills.json` apparaissent aussi lorsqu’elles sont encore vides.

## Proposer les traductions depuis le Studio

Dans **Commandants → Proposer en production**, cocher **Inclure les traductions du Studio** pour régénérer le manifeste, les dictionnaires et les références de texte. L’anglais, le français et les autres langues déjà distribuées sont inclus. Laisser tous les commandants décochés pour conserver les valeurs de jeu de la branche distante. Pour publier aussi les réglages de certains commandants, les sélectionner dans la liste.

Par défaut, tous les textes inclus doivent avoir été validés. Pour soumettre des textes non relus à la revue de la pull request, cocher **Inclure aussi les textes à relire** et confirmer. Cette opération conserve leur état de relecture. Une clé publiée disparue, un texte vide, un paramètre invalide ou une référence de pion absente bloque la proposition. Examiner les fichiers de la pull request avant de fusionner. Le paquet installé côté serveur ne change qu’après fusion et mise à jour de la dépendance.

Une proposition de commandants sans l’option de traduction conserve les dictionnaires de la branche distante et vérifie que les clés référencées sont disponibles. Le catalogue de travail est inclus dans la proposition de traduction, puis exclu du paquet npm.

## Préparer puis exporter les données de jeu

Depuis la racine du dépôt, générer un aperçu local dans `temp/translations/data/` avec les langues déjà distribuées, l’anglais et le français.

```sh
npm run translations:preview
```

Pour inclure une nouvelle langue complète, ajouter son code, par exemple `npm run translations:preview -- es`. L’aperçu accepte les textes à relire et refuse les entrées vides ou incorrectes. Une langue de travail supplémentaire reste à l’écart tant qu’elle n’est pas demandée. Le manifeste de l’aperçu indique les langues de la dernière génération.

Après validation de chaque texte des langues retenues, examiner l’aperçu puis lancer explicitement l’export local. Ajouter les mêmes codes supplémentaires à la commande d’export pour inclure ces langues.

```sh
npm run translations:export
npm run validate:data
git diff -- data
git status --short -- data
```

L’export vérifie les variables, les validations, les compétences et la conservation des clés déjà distribuées. Il écrit les fichiers suivants dans le dépôt local.

- `data/languages.json` contient `defaultLanguage` et les couples `code` et `name` des langues retenues.
- `data/locales/<code>.json` contient un dictionnaire plat UTF-8 pour chaque langue. Le paquet npm inclut ces fichiers. Les contextes et états de relecture restent dans le Studio.
- `data/commanders.json` fournit `nameKey` pour chaque commandant et `descriptionKey` pour une description renseignée. Les éléments de `soldierPawns`, `officerPawns` et `commanderPawns` exposent chacun `displayNameKey`. Lire directement cette propriété, par exemple `pawns.officer.Aegis_officer_1.name` pour Esteban. Les anciens noms et identifiants restent disponibles.
- `data/skills.json` conserve les références existantes et synchronise `displayName` avec le nom français pour les anciens consommateurs.

Contrôler aussi les nouveaux fichiers signalés par Git. La commande ne crée aucun commit et ne publie aucun paquet. Les changements suivent ensuite la procédure de revue habituelle du dépôt.

## Contrat prévu pour Unity et le serveur

La résolution reste à intégrer aux consommateurs. Le serveur pourra fournir une clé stable et des valeurs déjà calculées, par exemple pour une annonce de vague.

```json
{
  "key": "phases.wave",
  "params": { "wave": 2, "waveCount": 5 }
}
```

Le texte d’effet indisponible est associé à `skills.effectUnavailable` sans paramètre. Le consommateur doit traiter une description absente et un effet indisponible comme deux cas distincts.

Le client choisira la langue demandée lorsqu’elle figure dans le manifeste, sinon l’anglais. Pour chaque clé, chercher le texte dans cette langue puis en anglais. Si les deux manquent, signaler la clé pendant les tests. Remplacer toutes les occurrences de chaque paramètre nommé. Le résultat attendu est « Wave 2/5 » ou « Vague 2/5 ». La casse des titres et le style relèvent de l’affichage. La syntaxe actuelle ne traite ni expressions, ni balises, ni sélection automatique du pluriel. Revoir les objectifs avec une quantité de 1 avant de les intégrer.

Pour les compétences, `displayNameKey` désigne le nom, `descriptionKey` le modèle et `descriptionParams` associe chaque variable à une source numérique. Vérifier aussi les niveaux des compétences progressives. Exemple de correspondance historique pour une description de pion.

```json
{
  "descriptionKey": "skills.power-growth.description",
  "descriptionParams": {
    "powerBonusPerDecrement": "pawn.implicitSkillParams.powerBonusPerDecrement"
  }
}
```

Les chemins autorisés sont limités aux champs connus de `skill.<champ>` et `pawn.implicitSkillParams.<champ>`. Une charge peut ainsi utiliser `skill.chargeBonusPercent`. Un dictionnaire vide indique un modèle sans variable. Le serveur doit appliquer sa règle métier si une valeur manque ou signaler l’absence. Éviter de substituer zéro par défaut. Ne jamais exécuter une expression issue d’un texte.
