import type { TranslationCatalogData, TranslationCommand, TranslationEdit } from '@game-data/domain';

export async function fetchTranslations(revision?: number, command?: TranslationCommand): Promise<TranslationCatalogData> {
  const response = await fetch('/api/catalog/translations', command ? {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ revision, command }),
  } : { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Impossible de charger le catalogue.');
  return result;
}

export interface TextChange {
  key: string;
  texts: Partial<Record<string, string>>;
  /** Per language. By default a text typed in a form counts as reviewed. */
  reviewed?: Partial<Record<string, boolean>>;
}

/**
 * Writes texts typed in a catalog form. Empty fields never erase an existing text.
 * A text can only be reviewed once an English reference exists.
 */
export async function writeTexts(changes: readonly TextChange[]): Promise<TranslationCatalogData> {
  let data = await fetchTranslations();
  for (const change of changes) {
    const entry = data.entries.find(item => item.key === change.key);
    if (!entry) throw new Error('Clé de traduction absente : ' + change.key + '.');
    const english = (change.texts.en ?? '').trim() || entry.texts['en']?.value.trim() || '';
    const edits: Record<string, TranslationEdit> = {};
    for (const [code, value] of Object.entries(change.texts)) {
      const text = value?.trim();
      if (!text || text === entry.texts[code]?.value) continue;
      edits[code] = { value: text, reviewed: (change.reviewed?.[code] ?? true) && !!english, locked: entry.texts[code]?.locked ?? false };
    }
    if (Object.keys(edits).length) data = await fetchTranslations(data.revision, { type: 'edit', key: change.key, changes: edits });
  }
  return data;
}
