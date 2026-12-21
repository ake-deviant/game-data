import {
  proposalProblem, textProblem, type TranslationGroup, type TranslationCatalogData, type TranslationEntry, type TranslationProposal,
} from '@game-data/domain';

export const groupNames: Record<TranslationGroup, string> = {
  menu: 'Menus', settings: 'Options', controls: 'Commandes', audio: 'Audio',
  multiplayer: 'Multijoueur', commanders: 'Commandants', pawns: 'Pions', skills: 'Compétences',
  tactical: 'Tactique', hud: 'Interface de jeu', phases: 'Phases et tours', combat: 'Combat',
  puzzles: 'Puzzles', results: 'Résultats', errors: 'Erreurs', common: 'Textes communs',
};

export const states = {
  all: 'Toutes', missing: 'Vides', review: 'À relire', done: 'Validées',
  invalid: 'À corriger', locked: 'Protégées', agent: 'Agent',
};
export type TranslationFilter = keyof typeof states;
export interface TranslationRow {
  id: string;
  entry: TranslationEntry;
  code: string;
  state: 'missing' | 'review' | 'done' | 'invalid';
}
export interface ImportRow extends TranslationProposal {
  problem?: string;
  previous: string;
}

const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export class TranslationsPresenter {
  public readonly data: TranslationCatalogData;
  public constructor(data: TranslationCatalogData) { this.data = data; }

  public rows(target: string, search = '', group = '', filter: TranslationFilter = 'all') {
    const rows: TranslationRow[] = [];
    const query = fold(search.trim());
    const codes = target === '*' ? this.data.languages.map(l => l.code) : [target];
    for (const entry of this.data.entries) {
      if (group && entry.key.split('.')[0] !== group) continue;
      if (query && !fold([entry.key, entry.context, ...Object.values(entry.texts).map(t => t.value)].join(' ')).includes(query)) continue;
      for (const code of codes) {
        const cell = entry.texts[code];
        const state = !cell?.value.trim() ? 'missing' : textProblem(entry, cell.value) ? 'invalid'
          : cell.reviewed ? 'done' : 'review';
        if (filter === 'locked' ? !cell?.locked : filter === 'agent' ? cell?.origin !== 'agent'
          : filter !== 'all' && filter !== state) continue;
        rows.push({ id: code + ':' + entry.key, entry, code, state });
      }
    }
    return rows;
  }

  public exportBatch(language: string, group = '', missingOnly = false) {
    return {
      format: 'sba-translations-v1', language,
      instructions: 'Traduire english dans value. Conserver les clés, les versions et les variables. Retirer les lignes sans proposition.',
      proposals: this.data.entries.flatMap(entry => {
        if (group && !entry.key.startsWith(group + '.')) return [];
        const target = entry.texts[language];
        if (missingOnly && target?.value.trim()) return [];
        if (!entry.texts.en?.value || textProblem(entry, entry.texts.en.value) || target?.locked || target?.reviewed) return [];
        return [{
          key: entry.key, context: entry.context, variables: entry.variables,
          english: entry.texts.en.value, englishVersion: entry.texts.en.version,
          previous: target?.value ?? '', targetVersion: target?.version ?? 0, value: '',
        }];
      }),
    };
  }

  public preview(language: string, json: string): ImportRow[] {
    const batch = JSON.parse(json.replace(/^\uFEFF/, ''));
    if (batch?.format !== 'sba-translations-v1' || batch.language !== language || language === 'en'
        || !Array.isArray(batch.proposals) || batch.proposals.length > 10000)
      throw new Error('Choisissez un lot du Studio pour la langue sélectionnée.');
    const entries = new Map(this.data.entries.map(entry => [entry.key, entry]));
    const counts = new Map<string, number>();
    for (const row of batch.proposals) {
      if (typeof row?.key !== 'string' || typeof row.value !== 'string') throw new Error('Clé ou texte invalide.');
      counts.set(row.key, (counts.get(row.key) ?? 0) + 1);
    }
    return batch.proposals.map((row: TranslationProposal) => {
      const entry = entries.get(row.key);
      const previous = entry?.texts[language]?.value ?? '';
      const problem = counts.get(row.key)! > 1 ? 'Clé répétée' : proposalProblem(entry, language, row)
        ?? (previous === row.value.trim() ? 'Texte identique' : undefined);
      return { key: row.key, value: row.value, englishVersion: row.englishVersion,
        targetVersion: row.targetVersion, previous, problem };
    });
  }
}
