import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { TranslationConflict, type TranslationRepository } from '@game-data/application';
import {
  translationGroup, translationGroups, validLanguageCode, type TranslationCatalogData,
  type TranslationEntry, type TranslationGroup,
} from '@game-data/domain';
import { writeTranslationFiles } from './writeTranslationFiles.ts';

const manifest = z.strictObject({
  revision: z.number().int().nonnegative(),
  defaultLanguage: z.literal('en'),
  languages: z.array(z.strictObject({ code: z.string().refine(validLanguageCode), name: z.string().trim().min(1) })),
}).refine(({ languages }) => languages.some(l => l.code === 'en') && languages.some(l => l.code === 'fr')
  && new Set(languages.map(l => l.code)).size === languages.length, 'Langues du catalogue incohérentes.');

const state = z.strictObject({
  reviewed: z.boolean(), locked: z.boolean(), origin: z.enum(['initial', 'manual', 'agent']),
  version: z.number().int().positive(),
});
const registry = z.record(z.string(), z.strictObject({
  context: z.string(), variables: z.array(z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/)),
  states: z.record(z.string(), state).optional(),
}));
const dictionary = z.record(z.string(), z.string());
const initial = { origin: 'initial', version: 1, locked: false, reviewed: false } as const;

async function json(path: string) {
  return JSON.parse(await readFile(path, 'utf8'));
}

export class JsonTranslationRepository implements TranslationRepository {
  private queue = Promise.resolve();
  private readonly root: string;
  public constructor(root: string) { this.root = root; }

  public read() { return this.queue.then(() => this.load()); }

  private async load(): Promise<TranslationCatalogData> {
    const { revision, languages } = manifest.parse(await json(join(this.root, 'languages.json')));
    const codes = languages.map(language => language.code);
    const groups = await Promise.all(translationGroups.map(group => this.readGroup(group, codes)));
    return { revision, languages, entries: groups.flat() };
  }

  private async readGroup(group: TranslationGroup, codes: string[]): Promise<TranslationEntry[]> {
    const file = (folder: string) => join(this.root, folder, group + '.json');
    const definitions = registry.parse(await json(file('registry')));
    const dictionaries = await Promise.all(codes.map(async code => {
      const values = dictionary.parse(await json(file(code)));
      for (const key of Object.keys(values)) {
        if (!Object.hasOwn(definitions, key)) throw new Error('Clé absente du registre : ' + code + '/' + key);
      }
      return { code, values };
    }));
    return Object.entries(definitions).map(([key, { context, variables, states }]) => {
      if (translationGroup(key) !== group) throw new Error('Domaine incorrect pour ' + key);
      if (Object.keys(states ?? {}).some(code => !codes.includes(code))) throw new Error('Langue inconnue pour ' + key);
      const texts: TranslationEntry['texts'] = {};
      for (const { code, values } of dictionaries) {
        const value = values[key] ?? '';
        const metadata = states?.[code];
        if (value || metadata) texts[code] = { value, ...(metadata ?? initial) };
      }
      return { key, context, variables, texts };
    });
  }

  private async save(data: TranslationCatalogData) {
    const files = new Map<string, unknown>();
    const { revision, languages } = data;
    const info = manifest.parse({ revision, defaultLanguage: 'en', languages });
    const groups = new Map(translationGroups.map(g => [g, [] as TranslationEntry[]]));
    for (const entry of data.entries) groups.get(translationGroup(entry.key))!.push(entry);
    for (const [group, entries] of groups) {
      const definitions: z.infer<typeof registry> = {};
      for (const { key, context, variables, texts } of entries) {
        if (Object.hasOwn(definitions, key)) throw new Error('Clé en double : ' + key);
        const states: Record<string, z.infer<typeof state>> = {};
        for (const [code, { value: _value, ...metadata }] of Object.entries(texts)) {
          if (metadata.origin !== 'initial' || metadata.reviewed || metadata.locked || metadata.version !== 1)
            states[code] = metadata;
        }
        definitions[key] = { context, variables, ...(Object.keys(states).length ? { states } : {}) };
      }
      files.set(join(this.root, 'registry', group + '.json'), registry.parse(definitions));
      for (const { code } of languages) {
        const values = entries.map(({ key, texts }) => [key, texts[code]?.value ?? '']);
        files.set(join(this.root, code, group + '.json'), Object.fromEntries(values));
      }
    }
    files.set(join(this.root, 'languages.json'), info);
    await writeTranslationFiles(files);
  }

  public update(revision: number, change: (data: TranslationCatalogData) => void) {
    const operation = this.queue.then(async () => {
      const current = await this.load();
      if (current.revision !== revision)
        throw new TranslationConflict('Le catalogue a changé dans un autre onglet. Copiez votre saisie puis rechargez.');
      change(current);
      await this.save(current);
      return current;
    });
    this.queue = operation.then(() => undefined, () => undefined);
    return operation;
  }
}
