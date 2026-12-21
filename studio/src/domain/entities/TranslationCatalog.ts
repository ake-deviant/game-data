import { skillTextKeys } from '../services/ContentTranslationKeys.ts';

export const translationGroups = [
  'menu', 'settings', 'controls', 'audio', 'multiplayer', 'commanders', 'pawns', 'skills',
  'tactical', 'hud', 'phases', 'combat', 'puzzles', 'results', 'errors', 'common',
] as const;
export type TranslationGroup = typeof translationGroups[number];

export function translationGroup(key: string): TranslationGroup {
  const group = key.split('.')[0] as TranslationGroup;
  if (!translationGroups.includes(group) || !/^[a-z]+(\.[\w-]+)+$/.test(key))
    throw new TranslationProblem('Choisissez un domaine et une clé valide, par exemple menu.play.');
  return group;
}

export function validLanguageCode(code: string): boolean {
  if (!/^[a-z]{2,3}(-[A-Z][a-z]{3})?(-([A-Z]{2}|\d{3}))?$/.test(code) || /^(con|prn|aux|nul)$/.test(code))
    return false;
  try { return Intl.getCanonicalLocales(code)[0] === code; }
  catch { return false; }
}

export interface Translation {
  value: string;
  reviewed: boolean;
  locked: boolean;
  origin: 'initial' | 'manual' | 'agent';
  version: number;
}

export interface TranslationEntry {
  key: string;
  context: string;
  variables: string[];
  texts: Record<string, Translation>;
}

export interface TranslationCatalogData {
  revision: number;
  languages: { code: string; name: string }[];
  entries: TranslationEntry[];
}

export type TranslationEdit = Pick<Translation, 'value' | 'locked' | 'reviewed'>;
export interface TranslationProposal {
  key: string;
  englishVersion: number;
  targetVersion: number;
  value: string;
}

export type TranslationCommand =
  | { type: 'prepare'; kind: 'skill' | 'puzzle' | 'objective'; id: string; english: string; description: string }
  | { type: 'language'; code: string; name: string }
  | { type: 'key'; key: string; context: string; english: string }
  | { type: 'edit'; key: string; changes: Record<string, TranslationEdit> }
  | { type: 'import'; language: string; proposals: TranslationProposal[] };

export class TranslationProblem extends Error {}

export function variablesOf(text: string): string[] {
  const pattern = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;
  if (/[{}]/.test(text.replace(pattern, ''))) throw new TranslationProblem('Utilisez des variables de la forme {nom}.');
  return [...new Set([...text.matchAll(pattern)].map(match => match[1]))].sort();
}

export function textProblem(entry: TranslationEntry, value: string): string | undefined {
  if (!value.trim()) return;
  if (value.length > 5000) return 'Le texte dépasse 5 000 caractères.';
  if (/�|\p{L}\?\p{L}/u.test(value) || /\bXXX\b/.test(value)) return 'Corrigez les caractères abîmés ou le texte provisoire.';
  try {
    if (variablesOf(value).join() !== [...entry.variables].sort().join()) {
      return entry.variables.length
        ? 'Variables attendues : ' + entry.variables.map(v => '{' + v + '}').join(', ')
        : 'Aucune variable attendue.';
    }
  } catch { return 'Vérifiez les accolades des variables.'; }
}

export function proposalProblem(entry: TranslationEntry | undefined, lang: string, proposal: TranslationProposal) {
  if (!entry) return 'Clé inconnue';
  const target = entry.texts[lang];
  if (lang === 'en') return 'La référence se modifie manuellement.';
  if (target?.locked) return 'Texte protégé';
  if (target?.reviewed) return 'Texte déjà validé';
  if (!entry.texts.en?.value) return 'Anglais manquant';
  if (entry.texts.en.version !== proposal.englishVersion || (target?.version ?? 0) !== proposal.targetVersion)
    return 'Traduction ou anglais modifié depuis l’export';
  if (!proposal.value.trim()) return 'Proposition vide';
  return textProblem(entry, proposal.value);
}

export class TranslationCatalog {
  public readonly data: TranslationCatalogData;
  public constructor(data: TranslationCatalogData) { this.data = data; }

  public apply(command: TranslationCommand): void {
    switch (command.type) {
      case 'prepare': {
        const id = command.id.trim();
        if (!/^[\w-]{1,120}$/.test(id)) throw new TranslationProblem('Indiquez un identifiant sans espace ni point.');
        const keys = skillTextKeys(id);
        const items = command.kind === 'skill' ? [
          { key: keys.name, english: command.english, context: 'Compétence · ' + id + ' · Nom' },
          { key: keys.description, english: command.description, context: 'Compétence · ' + id + ' · Description' },
        ] : [{
          key: command.kind === 'objective' ? 'puzzles.objectives.' + id : 'puzzles.' + id + '.name',
          english: command.english, context: (command.kind === 'objective' ? 'Objectif · ' : 'Puzzle · ') + id,
        }];
        const draft = new TranslationCatalog({ ...this.data, entries: [] });
        for (const item of items) {
          if (this.data.entries.some(entry => entry.key === item.key))
            throw new TranslationProblem('Clé déjà enregistrée : ' + item.key);
          draft.apply({ type: 'key', ...item });
        }
        this.data.entries.push(...draft.data.entries);
        break;
      }
      case 'language': {
        let code: string;
        try { code = Intl.getCanonicalLocales(command.code.trim())[0]; }
        catch { throw new TranslationProblem('Code de langue invalide. Exemples : es, pt-BR, zh-Hans.'); }
        if (!code || !validLanguageCode(code) || !command.name.trim())
          throw new TranslationProblem('Indiquez un code de langue et un nom.');
        if (this.data.languages.some(lang => lang.code === code)) throw new TranslationProblem('Cette langue existe déjà.');
        this.data.languages.push({ code, name: command.name.trim() });
        break;
      }
      case 'key': {
        const key = command.key.trim();
        translationGroup(key);
        if (this.data.entries.some(entry => entry.key === key)) throw new TranslationProblem('Clé déjà enregistrée.');
        const english = command.english.trim();
        const entry = { key, context: command.context.trim(), variables: variablesOf(english), texts: {} };
        this.data.entries.push(entry);
        if (english) this.edit(entry, 'en', { value: english, reviewed: false, locked: false }, 'manual');
        break;
      }
      case 'edit': {
        const entry = this.data.entries.find(item => item.key === command.key);
        if (!entry) throw new TranslationProblem('Clé inconnue.');
        const english = command.changes.en;
        if (english) this.edit(entry, 'en', english, 'manual');
        for (const [lang, change] of Object.entries(command.changes)) {
          if (lang !== 'en') this.edit(entry, lang, change, 'manual');
        }
        break;
      }
      case 'import': {
        const seen = new Set<string>();
        const entries = new Map(this.data.entries.map(entry => [entry.key, entry]));
        for (const proposal of command.proposals) {
          const entry = entries.get(proposal.key);
          const problem = proposalProblem(entry, command.language, proposal);
          if (!entry || problem || seen.has(proposal.key))
            throw new TranslationProblem(proposal.key + ' — ' + (problem ?? 'Doublon'));
          seen.add(proposal.key);
          this.edit(entry, command.language, { value: proposal.value, reviewed: false, locked: false }, 'agent');
        }
        break;
      }
    }
    this.data.revision++;
  }

  private edit(entry: TranslationEntry, code: string, change: TranslationEdit, origin: Translation['origin']) {
    if (!this.data.languages.some(lang => lang.code === code)) throw new TranslationProblem('Langue inconnue.');
    const value = change.value.trim();
    const problem = textProblem(entry, value);
    if (problem) throw new TranslationProblem(problem);
    if (change.reviewed && (!value || (code !== 'en' && !entry.texts.en?.value)))
      throw new TranslationProblem('Complétez la référence anglaise et la traduction avant validation.');
    const old = entry.texts[code];
    if (code === 'en' && value !== old?.value) {
      for (const [lang, text] of Object.entries(entry.texts)) {
        if (lang !== 'en' && text.reviewed) {
          text.reviewed = false;
          text.version++;
        }
      }
    }
    entry.texts[code] = {
      value, reviewed: change.reviewed, locked: !!value && change.locked,
      version: (old?.version ?? 0) + 1, origin: old?.value === value ? old.origin : origin,
    };
  }
}
