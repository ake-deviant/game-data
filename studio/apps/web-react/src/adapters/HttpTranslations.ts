import type { TranslationCatalogData, TranslationCommand } from '@game-data/domain';

export async function fetchTranslations(revision?: number, command?: TranslationCommand): Promise<TranslationCatalogData> {
  const response = await fetch('/api/catalog/translations', command ? {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ revision, command }),
  } : { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Impossible de charger le catalogue.');
  return result;
}
