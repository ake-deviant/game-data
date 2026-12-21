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
