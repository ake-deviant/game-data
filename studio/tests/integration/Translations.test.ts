import { describe, it, expect } from 'vitest';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commanderTextKeys, pawnNameKey, TranslationCatalog, translationGroups, textProblem, type TranslationCatalogData } from '@game-data/domain';
import { linkProductionTranslations, CompileTranslations, ManageTranslations, TranslationConflict } from '@game-data/application';
import { JsonCommanderCatalogRepository, JsonSoldierPawnDefinitionRepository, JsonOfficerPawnDefinitionRepository,
  JsonCommanderPawnDefinitionRepository, JsonTranslationExporter, JsonTranslationRepository, JsonSkillCatalogRepository } from '@game-data/infrastructure';
import { TranslationsPresenter } from '@game-data/presentation';

const seed = fileURLToPath(new URL('../../store/localization', import.meta.url));
const skills = new JsonSkillCatalogRepository(fileURLToPath(new URL('../../../data/skills.json', import.meta.url)));
const make = () => {
  const data: TranslationCatalogData = {
    revision: 1, entries: [], languages: [{ code: 'en', name: 'English' }, { code: 'fr', name: 'Français' }],
  };
  const editor = new TranslationCatalog(data);
  editor.apply({ type: 'key', key: 'hud.turn', context: 'Tour', english: 'Turn {turn}' });
  return { editor, presenter: new TranslationsPresenter(data), data };
};

describe('Traductions du Studio', () => {
  it('contrôle les variables de chaque texte de compétence renseigné dans le catalogue interne', async () => {
    const data = await new ManageTranslations(new JsonTranslationRepository(seed), skills).list();
    const entries = new Map(data.entries.map(entry => [entry.key, entry]));
    for (const skill of await skills.findAll()) {
      expect(entries.has(skill.displayNameKey)).toBe(true);
      expect(entries.has(skill.descriptionKey)).toBe(true);
    }
    for (const entry of data.entries) {
      for (const text of Object.values(entry.texts)) {
        expect(textProblem(entry, text.value), entry.key).toBeUndefined();
      }
    }
  });

  it('inclut les langues vides, les clés sans texte et le filtrage combiné', () => {
    const { editor, presenter } = make();
    editor.apply({ type: 'language', code: 'pt-br', name: 'Português' });
    editor.apply({ type: 'key', key: 'menu.start', context: '', english: ' ' });
    expect(presenter.rows('*', '', '', 'missing')).toHaveLength(5);
    expect(presenter.rows('pt-BR', 'tour', 'hud', 'missing')).toHaveLength(1);
    expect(() => editor.apply({ type: 'language', code: 'pt-BR', name: 'Dupliquée' })).toThrow();
  });

  it('refuse une variable perdue et protège les textes humains lors des imports', () => {
    const { editor, presenter } = make();
    const batch = presenter.exportBatch('fr');
    const proposal = batch.proposals[0];
    proposal.value = 'Tour';
    expect(() => editor.apply({ type: 'import', language: 'fr', proposals: [proposal] })).toThrow(/Variables/);
    proposal.value = 'Tour {turn}';
    editor.apply({ type: 'edit', key: proposal.key, changes: {
      fr: { value: 'Le tour {turn}', locked: true, reviewed: true },
    } });
    expect(presenter.preview('fr', JSON.stringify(batch))[0].problem).toContain('protégé');
    expect(() => editor.apply({ type: 'import', language: 'fr', proposals: [proposal] })).toThrow(/protégé/);
    expect(presenter.exportBatch('fr').proposals).toHaveLength(0);
    editor.apply({ type: 'edit', key: proposal.key, changes: {
      en: { value: 'Current turn {turn}', locked: false, reviewed: true },
    } });
    expect(presenter.rows('fr', '', '', 'review')[0].entry.texts.fr.locked).toBe(true);
  });

  it('détecte les doublons, les lots obsolètes et les mauvaises langues', () => {
    const { editor, presenter } = make();
    const batch = presenter.exportBatch('fr');
    batch.proposals[0].value = 'Tour {turn}';
    expect(() => presenter.preview('es', JSON.stringify(batch))).toThrow();
    const duplicate = JSON.stringify({ ...batch, proposals: [...batch.proposals, ...batch.proposals] });
    expect(presenter.preview('fr', duplicate).every(row => row.problem)).toBe(true);
    editor.apply({ type: 'import', language: 'fr', proposals: batch.proposals });
    expect(presenter.rows('fr', '', '', 'agent')).toHaveLength(1);
    expect(() => editor.apply({ type: 'import', language: 'fr', proposals: batch.proposals })).toThrow(/modifié/);
  });

  it('crée les fiches d’une compétence ajoutée et les retire après sa suppression', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'sba-skill-texts-'));
    try {
      const catalog = join(folder, 'skills.json');
      await writeFile(catalog, await readFile(fileURLToPath(new URL('../../../data/skills.json', import.meta.url))));
      await cp(seed, join(folder, 'texts'), { recursive: true });
      const repository = new JsonSkillCatalogRepository(catalog);
      const service = new ManageTranslations(new JsonTranslationRepository(join(folder, 'texts')), repository);
      const keys = ['skills.sba-test.name', 'skills.sba-test.description'];
      await repository.create({
        group: 'player', id: 'sba-test', displayName: 'Test', visualKey: 'sba-test', descriptionParams: {},
        activationType: 'single', duration: { type: 'permanent' },
        levels: [{ skillPointCost: 1, requiredInfluencePoints: 1, effects: {} }],
      });
      const synced = await service.synchronize();
      expect(keys.every(key => synced.entries.some(entry => entry.key === key))).toBe(true);
      const kept = await service.forget(keys);
      expect(kept.revision).toBe(synced.revision);
      expect(keys.every(key => kept.entries.some(entry => entry.key === key))).toBe(true);
      const previous = (await repository.readDocument()).activablePlayerSkills.at(-1);
      const released = await repository.delete('sba-test', previous);
      expect(released).toEqual(keys);
      const cleaned = await service.forget([...released, 'skills.heavy-charge.name']);
      expect(cleaned.entries.filter(entry => keys.includes(entry.key))).toEqual([]);
      expect(cleaned.entries.some(entry => entry.key === 'skills.heavy-charge.name')).toBe(true);
      expect(cleaned.revision).toBe(synced.revision + 1);
    } finally { await rm(folder, { recursive: true, force: true }); }
  });

  it('enregistre dans un dossier isolé et refuse une écriture concurrente ou un lot partiel', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'sba-translations-'));
    try {
      const file = join(folder, 'draft');
      await cp(seed, file, { recursive: true });
      const service = new ManageTranslations(new JsonTranslationRepository(file), skills);
      const before = await service.list();
      const command = { type: 'language', code: 'es-419', name: 'Español latinoamericano' } as const;
      const result = await service.change(before.revision, command);
      await expect(service.change(before.revision, command)).rejects.toBeInstanceOf(TranslationConflict);
      const files = await Promise.all(translationGroups.map(async group => {
        const path = join(file, 'es-419', group + '.json');
        return JSON.parse(await readFile(path, 'utf8'));
      }));
      expect(Object.values(Object.assign({}, ...files))).toEqual(result.entries.map(() => ''));
      const presenter = new TranslationsPresenter(result);
      const proposal = presenter.exportBatch('es-419').proposals[0];
      await expect(service.change(result.revision, { type: 'import', language: 'es-419', proposals: [
        { ...proposal, value: proposal.english }, { ...proposal, key: 'unknown.key', value: 'ABC' },
      ] })).rejects.toThrow();
      expect(await service.list()).toEqual(result);
    } finally { await rm(folder, { recursive: true, force: true }); }
  });
});

describe('Catalogue par groupe et export du jeu', () => {
  it('limite les lots au groupe et aux textes vides sans écraser une correction', () => {
    const { editor, presenter } = make();
    editor.apply({ type: 'key', key: 'menu.play', english: 'Play', context: 'Bouton' });
    expect(() => editor.apply({ type: 'key', key: 'other.play', english: '', context: '' })).toThrow(/domaine/);
    expect(() => editor.apply({ type: 'language', code: '../fr', name: 'Test' })).toThrow();
    expect(presenter.exportBatch('fr', 'menu').proposals.map(p => p.key)).toEqual(['menu.play']);
    editor.apply({ type: 'edit', key: 'menu.play', changes: {
      fr: { value: 'Jouer', reviewed: false, locked: false },
    } });
    expect(presenter.exportBatch('fr', '', true).proposals.map(p => p.key)).toEqual(['hud.turn']);
  });

  it('conserve les versions, protections et textes après rechargement et détecte une clé orpheline', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'sba-groups-'));
    try {
      await cp(seed, folder, { recursive: true });
      const service = new ManageTranslations(new JsonTranslationRepository(folder), skills);
      const data = await service.list();
      const entry = data.entries.find(e => e.key === 'menu.localGame')!;
      const next = await service.change(data.revision, { type: 'edit', key: entry.key, changes: {
        fr: { value: 'Jeu local', reviewed: true, locked: true },
      } });
      const result = await new JsonTranslationRepository(folder).read();
      expect(result).toEqual(next);
      expect(result.entries.find(e => e.key === entry.key)?.texts.fr).toEqual({
        value: 'Jeu local', reviewed: true, locked: true, version: entry.texts.fr.version + 1, origin: 'manual',
      });
      const path = join(folder, 'fr/menu.json');
      const values = JSON.parse(await readFile(path, 'utf8'));
      expect(values[entry.key]).toBe('Jeu local');
      await writeFile(path, JSON.stringify({ ...values, 'menu.orphan': 'Oubli' }));
      await expect(service.list()).rejects.toThrow(/registre/);
    } finally { await rm(folder, { recursive: true, force: true }); }
  });

  it('bloque un export incomplet, invalide ou non relu, y compris pour une nouvelle langue', async () => {
    const compiler = new CompileTranslations(skills);
    const { data, editor } = make();
    await expect(compiler.execute(data, 'preview')).rejects.toThrow(/vide/);
    editor.apply({ type: 'edit', key: 'hud.turn', changes: {
      fr: { value: 'Tour {turn}', reviewed: true, locked: false },
    } });
    await expect(compiler.execute(data, 'export')).rejects.toThrow(/à relire/);
    await expect(compiler.execute(data, 'export', ['de'])).rejects.toThrow(/Langue/);
    editor.apply({ type: 'language', code: 'de', name: 'Deutsch' });
    await expect(compiler.execute(data, 'preview', ['de'])).rejects.toThrow(/de · hud.turn/);
    data.entries[0].texts.fr.value = 'Tour';
    await expect(compiler.execute(data, 'preview')).rejects.toThrow(/Variables/);
  });

  it('produit des dictionnaires plats sans métadonnées et préserve le contrat hérité', async () => {
    const data = await new ManageTranslations(new JsonTranslationRepository(seed), skills).list();
    const compiler = new CompileTranslations(skills);
    for (const entry of data.entries) {
      for (const code of ['en', 'fr']) {
        const cell = entry.texts[code];
        if (cell?.value) cell.reviewed = true;
        else entry.texts[code] = { reviewed: true, locked: false, version: 1, origin: 'manual',
          value: 'Test ' + entry.variables.map(v => '{' + v + '}').join(' ') };
      }
    }
    const preview = await compiler.execute(data, 'preview');
    const bundle = await compiler.execute(data, 'export');
    expect(bundle).toEqual(preview);
    expect(bundle.manifest.defaultLanguage).toBe('en');
    expect(Object.keys(bundle.locales.en)).toEqual(Object.keys(bundle.locales.fr));
    expect(Object.keys(bundle.locales.en)).toHaveLength(data.entries.length);
    const folder = await mkdtemp(join(tmpdir(), 'sba-export-'));
    try {
      const source = fileURLToPath(new URL('../../../data', import.meta.url));
      const exporter = new JsonTranslationExporter(source);
      await exporter.write(bundle, folder);
      expect(JSON.parse(await readFile(join(folder, 'languages.json'), 'utf8'))).toEqual(bundle.manifest);
      const fr = JSON.parse(await readFile(join(folder, 'locales/fr.json'), 'utf8'));
      expect(fr).toEqual(bundle.locales.fr);
      const documents = JSON.parse(await readFile(join(folder, 'commanders.json'), 'utf8'));
      const { officerPawns } = documents[0].baseStats;
      const key = pawnNameKey('officer', officerPawns[0].id);
      expect(officerPawns[0].displayNameKey).toBe(key);
      expect(fr[key]).toBeTruthy();
      expect(() => linkProductionTranslations(documents, { ...bundle.locales, fr: { ...fr, [key]: '' } }))
        .toThrow(key);
      expect(() => linkProductionTranslations(documents, { ...bundle.locales, fr: { ...fr, 'skills.effectUnavailable': '' } }))
        .toThrow('skills.effectUnavailable');
      const published = await new JsonSkillCatalogRepository(join(folder, 'skills.json')).findAll();
      for (const skill of published) expect(skill.displayName).toBe(fr[skill.displayNameKey]);
      delete bundle.locales.fr['skills.defense-total-frontline.name'];
      await expect(exporter.write(bundle, folder)).rejects.toThrow(/absente/);
    } finally { await rm(folder, { recursive: true, force: true }); }
  });
});

describe('Traductions des fiches de contenu', () => {
  it('prépare les deux clés des compétences et conserve les modèles des objectifs', () => {
    const { editor, data } = make();
    const command = { type: 'prepare', kind: 'skill', id: 'my-skill', english: 'Shield',
      description: 'Gain {power} power.' } as const;
    editor.apply(command);
    expect(data.entries.at(-2)?.key).toBe('skills.my-skill.name');
    expect(data.entries.at(-1)).toMatchObject({ key: 'skills.my-skill.description', variables: ['power'] });
    expect(() => editor.apply(command)).toThrow(/déjà/);
    const count = data.entries.length;
    expect(() => editor.apply({ ...command, id: 'bad', description: '{' })).toThrow();
    expect(data.entries.length).toBe(count);
    editor.apply({ ...command, kind: 'objective', id: 'survive-turns', english: 'Survive {turns} turns' });
    expect(data.entries.at(-1)).toMatchObject({ key: 'puzzles.objectives.survive-turns', variables: ['turns'] });
    editor.apply({ ...command, kind: 'puzzle', id: 'puzzle-999', english: 'New puzzle' });
    expect(data.entries.at(-1)?.key).toBe('puzzles.puzzle-999.name');
  });

  it('distingue les rôles et les identifiants spéciaux', () => {
    expect(pawnNameKey('officer', 'Aegis_officer_1')).toBe('pawns.officer.Aegis_officer_1.name');
    expect(pawnNameKey('commander', 'A')).not.toBe(pawnNameKey('soldier', 'A'));
    expect(commanderTextKeys('Été 1').name).toMatch(/^commanders\.[\w-]+\.name$/);
    expect(commanderTextKeys('Été 1').name).not.toBe(commanderTextKeys('Ete-1').name);
  });

  it('synchronise les fiches, conserve la saisie manuelle et reprend les traductions lors du renommage', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'sba-content-'));
    try {
      await cp(seed, join(folder, 'draft'), { recursive: true });
      await cp(join(seed, '../catalog'), join(folder, 'catalog'), { recursive: true });
      const file = (name: string) => join(folder, 'catalog', name + '.json');
      const repo = new JsonTranslationRepository(join(folder, 'draft'));
      const service = new ManageTranslations(repo, skills, {
        commanders: new JsonCommanderCatalogRepository(file('commanders')),
        pawns: {
          soldier: new JsonSoldierPawnDefinitionRepository(file('soldierPawnDefinitions')),
          officer: new JsonOfficerPawnDefinitionRepository(file('officerPawnDefinitions')),
          commander: new JsonCommanderPawnDefinitionRepository(file('commanderPawnDefinitions')),
        },
      });
      const append = async (name: string, fields: Record<string, string>) => {
        const items = JSON.parse(await readFile(file(name), 'utf8'));
        items.push({ ...items[0], ...fields });
        await writeFile(file(name), JSON.stringify(items));
      };
      await append('commanders', { id: 'qa', name: 'Test', description: 'Test description' });
      await append('officerPawnDefinitions', { id: 'qa', displayName: 'Test' });
      const first = await service.synchronize();
      const names = first.entries.map(e => e.key);
      expect(names).toContain('commanders.qa.name');
      expect(names).toContain('commanders.qa.description');
      expect(names).toContain('pawns.officer.qa.name');
      expect((await service.synchronize()).revision).toBe(first.revision);
      const key = 'pawns.officer.qa.name';
      const text = { value: 'Le guetteur', locked: true, reviewed: true };
      await service.change(first.revision, { type: 'edit', key, changes: {
        en: { ...text, value: 'The watcher' }, fr: text,
      } });
      const path = file('officerPawnDefinitions');
      const items = JSON.parse(await readFile(path, 'utf8'));
      items.at(-1).id = 'qa-2';
      await writeFile(path, JSON.stringify(items));
      await service.synchronize({ role: 'officer', previousId: 'qa', id: 'qa-2' });
      const stored = await repo.read();
      for (const id of [key, 'pawns.officer.qa-2.name'])
        expect(stored.entries.find(e => e.key === id)?.texts.fr).toMatchObject(text);
    } finally { await rm(folder, { recursive: true, force: true }); }
  });
});
