import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  findSkill, skillDraftProblems, skillDraftToInput, skillEntries, skillToDraft,
  type SkillCatalogData, type SkillGroup,
} from '@game-data/presentation';
import { SkillCatalogApiHandler } from '../../apps/web-react/vite/SkillCatalogApiHandler';
import { createSkillUsage } from '../../apps/web-react/vite/SkillUsage';
import { PawnSkillMother } from '../fixtures/domain/PawnSkillMother';
import { JsonSkillCatalogRepository } from '../../src/infrastructure/json/JsonSkillCatalogRepository';

const production = fileURLToPath(new URL('../../../data/skills.json', import.meta.url));
const directories: string[] = [];

async function catalogFile(content?: unknown) {
  const directory = await mkdtemp(join(tmpdir(), 'studio-skills-'));
  directories.push(directory);
  const file = join(directory, 'skills.json');
  if (content === undefined) await copyFile(production, file);
  else await writeFile(file, JSON.stringify(content, null, 2) + '\n', 'utf8');
  const repository = new JsonSkillCatalogRepository(file);
  return { file, repository, api: new SkillCatalogApiHandler(repository) };
}

const read = async (file: string) => JSON.parse(await readFile(file, 'utf8'));

afterEach(async () => {
  await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })));
});

const pawnSkill = {
  group: 'pawn', id: 'shield-wall', displayName: 'Mur de boucliers', visualKey: 'shield-wall',
  descriptionParams: { percent: 'pawn.implicitSkillParams.frontlineDamageAbsorptionPercent' },
  triggerPhase: 'attack', activationType: 'progressive', charge: false,
  levels: [
    { skillPointCost: 3, requiredInfluencePoints: 6, implicitSkillParams: { frontlineDamageAbsorptionPercent: 10 } },
    { skillPointCost: 6, requiredInfluencePoints: 12, implicitSkillParams: { frontlineDamageAbsorptionPercent: 20 } },
  ],
} as const;

const playerSkill = {
  group: 'player', id: 'ranged-attack-fusion', displayName: 'Fusion à distance', visualKey: 'ranged-attack-fusion',
  descriptionParams: {}, activationType: 'single', duration: { type: 'permanent' },
  levels: [{ skillPointCost: 5, requiredInfluencePoints: 15, effects: {} }],
} as const;

describe('Gestion du catalogue de compétences', () => {
  it('réenregistre chaque compétence de production sans modifier le fichier', async () => {
    const { file, repository } = await catalogFile();
    const original = await readFile(file, 'utf8');
    const catalog = await repository.readDocument() as unknown as SkillCatalogData;
    const ids = [...catalog.pawnSkillVisuals, ...catalog.activablePlayerSkills].map(skill => skill.id);
    for (const group of ['pawn', 'player'] as SkillGroup[]) {
      for (const entry of skillEntries(catalog, group)) {
        const draft = skillToDraft(entry, group);
        expect(skillDraftProblems(draft, ids.filter(id => id !== entry.id)), entry.id).toEqual([]);
        await repository.replace(skillDraftToInput(draft), entry);
      }
    }
    expect(await readFile(file, 'utf8')).toBe(original);
  });

  it('crée une compétence de pion progressive avec ses clés de traduction', async () => {
    const { file, api } = await catalogFile();
    const response = await api.handleCreate({ skill: pawnSkill });
    expect(response.status).toBe(201);
    const created = (await read(file)).pawnSkillVisuals.at(-1);
    expect(created).toEqual({
      id: 'shield-wall', displayName: 'Mur de boucliers', visualKey: 'shield-wall', triggerPhase: 'attack',
      displayNameKey: 'skills.shield-wall.name', descriptionKey: 'skills.shield-wall.description',
      descriptionParams: { percent: 'pawn.implicitSkillParams.frontlineDamageAbsorptionPercent' },
      activationType: 'progressive',
      levels: [
        { level: 1, skillPointCost: 3, requiredInfluencePoints: 6, implicitSkillParams: { frontlineDamageAbsorptionPercent: 10 } },
        { level: 2, skillPointCost: 6, requiredInfluencePoints: 12, implicitSkillParams: { frontlineDamageAbsorptionPercent: 20 } },
      ],
    });
    expect(findSkill(response.body as SkillCatalogData, 'shield-wall')?.group).toBe('pawn');
    expect((await api.handleCreate({ skill: pawnSkill })).status).toBe(409);
  });

  it('crée une compétence joueur permanente ou réactivable au format attendu par le serveur', async () => {
    const { file, api } = await catalogFile();
    expect((await api.handleCreate({ skill: playerSkill })).status).toBe(201);
    expect((await read(file)).activablePlayerSkills.at(-1)).toEqual({
      id: 'ranged-attack-fusion', displayName: 'Fusion à distance', visualKey: 'ranged-attack-fusion',
      skillDelay: null, delayIllimited: true,
      displayNameKey: 'skills.ranged-attack-fusion.name', descriptionKey: 'skills.ranged-attack-fusion.description',
      descriptionParams: {}, activationType: 'single',
      levels: [{ level: 1, skillPointCost: 5, requiredInfluencePoints: 15 }],
    });
    const cooldown = {
      ...playerSkill, id: 'wall-breaker', duration: { type: 'cooldown', turns: 3 },
      descriptionParams: { amount: 'skill.freeWallDestructs' },
      levels: [{ skillPointCost: 3, requiredInfluencePoints: 15, effects: { freeWallDestructs: 4 } }],
    };
    expect((await api.handleCreate({ skill: cooldown })).status).toBe(201);
    const saved = (await read(file)).activablePlayerSkills.at(-1);
    expect(saved).toMatchObject({ skillDelay: 3, levels: [{ level: 1, freeWallDestructs: 4 }] });
    expect(saved).not.toHaveProperty('delayIllimited');
  });

  it('refuse les entrées hors schéma sans toucher au fichier', async () => {
    const { file, api } = await catalogFile();
    const original = await readFile(file, 'utf8');
    const attempts = [
      { ...pawnSkill, id: 'with space' },
      { ...pawnSkill, id: '-leading' },
      { ...pawnSkill, unknownField: true },
      { ...pawnSkill, triggerPhase: 'never' },
      { ...pawnSkill, levels: [{ skillPointCost: 3, implicitSkillParams: { frontlineDamageAbsorptionPercent: 10 } }] },
      { ...pawnSkill, levels: [{ implicitSkillParams: { frontlineDamageAbsorptionPercent: 150 } }] },
      { ...pawnSkill, levels: [{ implicitSkillParams: { inventedEffect: 1 } }] },
      { ...pawnSkill, levels: [{ implicitSkillParams: {} }] },
      { ...pawnSkill, activationType: 'single' },
      { ...playerSkill, duration: undefined },
      { ...playerSkill, activationType: 'progressive' },
      { ...playerSkill, levels: [{ skillPointCost: 1.5, requiredInfluencePoints: 1, effects: {} }] },
      { ...playerSkill, levels: [{ skillPointCost: 1, requiredInfluencePoints: 1, effects: { extraPawnSlots: 1.5 } }] },
    ];
    for (const skill of attempts) expect((await api.handleCreate({ skill })).status, JSON.stringify(skill)).toBe(400);
    expect((await api.handleCreate({ skill: { ...pawnSkill, id: 'heavy-charge' } })).status).toBe(409);
    expect((await api.handleCreate({ skill: { ...playerSkill, id: 'heavy-charge' } })).status).toBe(409);
    expect((await api.handleCreate({
      skill: { ...playerSkill, descriptionParams: { slots: 'skill.extraPawnSlots' } },
    })).status).toBe(422);
    expect((await api.handleCreate({
      skill: { ...pawnSkill, descriptionParams: { percent: 'pawn.implicitSkillParams.unknown' } },
    })).status).toBe(422);
    expect(await readFile(file, 'utf8')).toBe(original);
  });

  it('modifie l’identité et le comportement en refusant une version périmée', async () => {
    const { file, repository, api } = await catalogFile();
    await api.handleCreate({ skill: playerSkill });
    const [previous] = (await repository.readDocument()).activablePlayerSkills.slice(-1);
    const renamed = { ...playerSkill, displayName: 'Fusion des tirs', duration: { type: 'cooldown', turns: 2 } };
    expect((await api.handleUpdate({ skill: renamed, previous })).status).toBe(200);
    expect((await read(file)).activablePlayerSkills.at(-1)).toMatchObject({ displayName: 'Fusion des tirs', skillDelay: 2 });
    expect((await api.handleUpdate({ skill: renamed, previous })).status).toBe(409);
    const [current] = (await repository.readDocument()).activablePlayerSkills.slice(-1);
    expect((await api.handleUpdate({ skill: { ...pawnSkill, id: playerSkill.id }, previous: current })).status).toBe(422);
    expect((await api.handleUpdate({ skill: { ...pawnSkill, id: 'missing' }, previous: current })).status).toBe(404);
  });

  it('valide et enregistre les deux conditions d’achat sans modifier les autres champs', async () => {
    const fixture = PawnSkillMother.liaisonWithoutPurchaseDocument();
    const { file, repository, api } = await catalogFile({ pawnSkillVisuals: [fixture], activablePlayerSkills: [] });
    const original = await read(file);
    const [previous] = (await repository.readDocument()).pawnSkillVisuals;
    const draft = skillToDraft(previous as never, 'pawn');
    draft.levels[0].skillPointCost = '4';
    expect(skillDraftProblems(draft).map(problem => problem.field)).toEqual(['levels.0.costs']);
    const partial = skillDraftToInput(draft);
    expect((await api.handleUpdate({ skill: partial, previous })).status).toBe(400);
    expect(await read(file)).toEqual(original);

    draft.levels[0].requiredInfluencePoints = '7';
    expect((await api.handleUpdate({ skill: skillDraftToInput(draft), previous })).status).toBe(200);
    Object.assign(original.pawnSkillVisuals[0].levels[0], { skillPointCost: 4, requiredInfluencePoints: 7 });
    expect(await read(file)).toEqual(original);
  });

  it('place les champs ajoutés à leur position habituelle sans déplacer les autres', async () => {
    const { file, repository, api } = await catalogFile({ pawnSkillVisuals: [], activablePlayerSkills: [] });
    await api.handleCreate({ skill: { ...pawnSkill, levels: pawnSkill.levels.map(({ implicitSkillParams }) => ({ implicitSkillParams })) } });
    const [previous] = (await repository.readDocument()).pawnSkillVisuals;
    expect((await api.handleUpdate({ skill: { ...pawnSkill, charge: true }, previous })).status).toBe(200);
    const [saved] = (await read(file)).pawnSkillVisuals;
    expect(Object.keys(saved.levels[0])).toEqual(['level', 'skillPointCost', 'requiredInfluencePoints', 'implicitSkillParams']);
    expect(Object.keys(saved).slice(-3)).toEqual(['activationType', 'kind', 'levels']);
  });

  it('rend Synergie de Liaison progressive et protège ses assignations', async () => {
    const fixture = {
      ...PawnSkillMother.liaisonWithoutPurchaseDocument(),
      id: 'liaison-power-bonus',
      descriptionParams: { liaisonBonusPercent: 'pawn.implicitSkillParams.liaisonBonusPercent' },
      levels: [{ level: 1, implicitSkillParams: { liaisonBonusPercent: 10 } }],
    };
    const { repository } = await catalogFile({ pawnSkillVisuals: [fixture], activablePlayerSkills: [] });
    let assignedMaximum = 2;
    const api = new SkillCatalogApiHandler(repository, createSkillUsage(async () => [{
      label: 'le pion test',
      data: { maxSkillLevels: { 'liaison-power-bonus': assignedMaximum } },
    }]));
    const current = async () => (await repository.readDocument()).pawnSkillVisuals[0];
    const draft = skillToDraft(await current() as never, 'pawn');
    const promoted = {
      ...draft, activationType: 'progressive' as const,
      levels: [draft.levels[0], { ...draft.levels[0], effects: [{ key: 'liaisonBonusPercent', value: '20' }] }],
    };
    expect((await api.handleUpdate({ skill: skillDraftToInput(promoted), previous: await current() })).status).toBe(200);
    const saved = await current();
    expect(saved.activationType).toBe('progressive');
    expect(saved.levels?.map(level => level.implicitSkillParams)).toEqual([{ liaisonBonusPercent: 10 }, { liaisonBonusPercent: 20 }]);

    const reduced = skillDraftToInput({ ...promoted, levels: promoted.levels.slice(0, 1) });
    const refused = await api.handleUpdate({ skill: reduced, previous: saved });
    expect(refused).toMatchObject({ status: 422, body: { error: expect.stringContaining('le pion test') } });
    expect((await current()).levels).toHaveLength(2);
    assignedMaximum = 1;
    expect((await api.handleUpdate({ skill: reduced, previous: saved })).status).toBe(200);
    expect((await current()).levels).toHaveLength(1);
  });

  it('supprime une compétence inutilisée et libère ses clés de traduction', async () => {
    const { file, repository } = await catalogFile();
    let owners = [{ label: 'le commandant 12', data: { skills: ['ranged-attack-fusion'] } }];
    const api = new SkillCatalogApiHandler(repository, createSkillUsage(async () => owners));
    await api.handleCreate({ skill: playerSkill });
    const previous = (await repository.readDocument()).activablePlayerSkills.at(-1)!;
    const blocked = await api.handleDelete(playerSkill.id, { previous });
    expect(blocked).toMatchObject({ status: 422, body: { error: expect.stringContaining('le commandant 12') } });
    owners = [];
    const deleted = await api.handleDelete(playerSkill.id, { previous });
    expect(deleted.status).toBe(200);
    expect(deleted.releasedTranslationKeys).toEqual(['skills.ranged-attack-fusion.name', 'skills.ranged-attack-fusion.description']);
    expect(await readFile(file, 'utf8')).toBe(await readFile(production, 'utf8'));
    expect((await api.handleDelete(playerSkill.id, { previous })).status).toBe(404);
  });
});
