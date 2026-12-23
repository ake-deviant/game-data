import type { SkillDefinitionInput } from '@game-data/application';
import type { TranslationCatalogData, TranslationEdit } from '@game-data/domain';
import type { SkillCatalogData, SkillCatalogEntry } from '@game-data/presentation';
import { fetchTranslations } from './HttpTranslations';

const endpoint = '/api/catalog/skills';
const json = { 'content-type': 'application/json' };

export interface SkillCatalogResult {
  catalog: SkillCatalogData;
  /** The catalog was saved but its translation keys still need a synchronization. */
  translationPending: boolean;
}

async function send(url: string, init: RequestInit = {}): Promise<SkillCatalogResult> {
  const response = await fetch(url, { cache: 'no-store', ...init });
  let body: { error?: string } & Partial<SkillCatalogData>;
  try { body = await response.json(); } catch { throw new Error('Réponse illisible du Studio (HTTP ' + response.status + ').'); }
  if (!response.ok) throw new Error(body.error ?? 'Erreur HTTP ' + response.status);
  return { catalog: body as SkillCatalogData, translationPending: response.headers.get('X-Translation-Sync') === 'pending' };
}

export const skillCatalogClient = {
  list: (signal?: AbortSignal) => send(endpoint, { signal }),
  create: (skill: SkillDefinitionInput) => send(endpoint, { method: 'POST', headers: json, body: JSON.stringify({ skill }) }),
  update: (skill: SkillDefinitionInput, previous: SkillCatalogEntry) =>
    send(endpoint, { method: 'PUT', headers: json, body: JSON.stringify({ skill, previous }) }),
  remove: (id: string, previous: SkillCatalogEntry) =>
    send(endpoint + '/' + encodeURIComponent(id), { method: 'DELETE', headers: json, body: JSON.stringify({ previous }) }),
};

export interface SkillTextChange {
  key: string;
  texts: Partial<Record<'en' | 'fr', string>>;
}

/**
 * Writes texts typed in the skill editor. Empty fields never erase an existing text.
 * A text counts as reviewed since its author typed it here; a translation needs the English reference first.
 */
export async function writeSkillTexts(changes: readonly SkillTextChange[]): Promise<TranslationCatalogData> {
  let data = await fetchTranslations();
  for (const change of changes) {
    const entry = data.entries.find(item => item.key === change.key);
    if (!entry) throw new Error('Clé de traduction absente : ' + change.key + '.');
    const english = (change.texts.en ?? '').trim() || entry.texts['en']?.value.trim() || '';
    const edits: Record<string, TranslationEdit> = {};
    for (const [code, value] of Object.entries(change.texts)) {
      const text = value?.trim();
      if (!text || text === entry.texts[code]?.value) continue;
      edits[code] = { value: text, reviewed: !!english, locked: entry.texts[code]?.locked ?? false };
    }
    if (Object.keys(edits).length) data = await fetchTranslations(data.revision, { type: 'edit', key: change.key, changes: edits });
  }
  return data;
}
