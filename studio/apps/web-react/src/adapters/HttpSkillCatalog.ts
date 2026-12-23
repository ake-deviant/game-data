import type { SkillDefinitionInput } from '@game-data/application';
import type { SkillCatalogData, SkillCatalogEntry } from '@game-data/presentation';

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
