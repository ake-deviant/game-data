import { describe, expect, it } from 'vitest';
import {
  emptySkillDraft, skillDraftProblems, skillDraftToInput, skillSourceOptions, skillTextProblem, skillTextsProblems,
  suggestedParamName, withActivationType, withAddedLevel, withSkillId, withoutLastLevel,
} from '@game-data/presentation';

const fields = (draft: Parameters<typeof skillDraftProblems>[0], taken: string[] = []) =>
  skillDraftProblems(draft, taken).map(problem => problem.field);

describe('SkillEditorModel', () => {
  it('fait suivre la clé visuelle à l’identifiant tant qu’elle n’a pas été choisie', () => {
    let draft = withSkillId(emptySkillDraft('player'), 'melee');
    draft = withSkillId(draft, 'melee-fusion');
    expect(draft.visualKey).toBe('melee-fusion');
    draft = withSkillId({ ...draft, visualKey: 'fusion-icon' }, 'melee-attack-fusion');
    expect(draft.visualKey).toBe('fusion-icon');
  });

  it('signale les champs obligatoires et les identifiants pris ou mal formés', () => {
    expect(fields(emptySkillDraft('player'))).toEqual([
      'id', 'displayName', 'visualKey', 'levels.0.skillPointCost', 'levels.0.requiredInfluencePoints',
    ]);
    const base = { ...emptySkillDraft('pawn'), displayName: 'Nom', visualKey: 'icone' };
    expect(fields({ ...base, id: 'Avec espace' })).toEqual(['id']);
    expect(fields({ ...base, id: 'heavy-charge' }, ['heavy-charge'])).toEqual(['id']);
    expect(fields({ ...base, id: 'new-skill' })).toEqual([]);
  });

  it('applique les règles des effets et de la progression', () => {
    let draft = { ...emptySkillDraft('pawn'), id: 'wall', displayName: 'Mur', visualKey: 'wall' };
    draft = withActivationType(draft, 'progressive');
    expect(fields(draft)).toEqual(['levels.0.effects']);
    draft.levels[0].effects = [{ key: 'heavyChargePercent', value: '150' }];
    expect(fields(draft)).toEqual(['levels.0.effects.0']);
    draft.levels[0].effects = [{ key: 'heavyChargePercent', value: '15' }, { key: 'heavyChargePercent', value: '20' }];
    expect(fields(draft)).toEqual(['levels.0.effects.1']);
    draft.levels[0].effects = [{ key: 'heavyChargePercent', value: '15' }];
    draft = withAddedLevel(draft);
    expect(draft.levels).toHaveLength(2);
    expect(fields(draft)).toEqual([]);
    expect(withActivationType(draft, 'single').levels).toHaveLength(1);
    expect(withoutLastLevel(withoutLastLevel(draft)).levels).toHaveLength(1);
  });

  it('propose uniquement les valeurs que la validation des textes accepte', () => {
    const single = { ...emptySkillDraft('player'), duration: 'cooldown' as const };
    single.levels[0].effects = [{ key: 'freeWallDestructs', value: '2' }, { key: 'extraPawnSlots', value: '1' }];
    expect(skillSourceOptions(single).map(option => option.value)).toEqual([
      'skill.skillPointCost', 'skill.requiredInfluencePoints', 'skill.skillDelay', 'skill.freeWallDestructs',
    ]);
    const progressive = withAddedLevel(withActivationType(single, 'progressive'));
    progressive.levels[1].effects = [{ key: 'freeWallDestructs', value: '3' }];
    expect(skillSourceOptions(progressive).map(option => option.field)).toEqual([
      'skillPointCost', 'requiredInfluencePoints', 'freeWallDestructs',
    ]);
    expect(skillSourceOptions(progressive, 0).map(option => option.field)).toContain('extraPawnSlots');
    const pawn = emptySkillDraft('pawn');
    pawn.levels[0].effects = [{ key: 'targetedShotBonusPercent', value: '30' }];
    expect(skillSourceOptions(pawn)[0].value).toBe('pawn.implicitSkillParams.targetedShotBonusPercent');
    expect(suggestedParamName('skill.skillDelay', ['skillDelay'])).toBe('skillDelay2');
  });

  it('construit la charge utile de l’API', () => {
    const draft = {
      ...emptySkillDraft('player'), id: 'melee-attack-fusion', displayName: 'Fusion', visualKey: 'melee-attack-fusion',
      duration: 'cooldown' as const, cooldownTurns: '2',
      descriptionParams: [{ name: 'turns', source: 'skill.skillDelay' }],
    };
    draft.levels[0] = { ...draft.levels[0], skillPointCost: '5', requiredInfluencePoints: '15' };
    expect(skillDraftProblems(draft)).toEqual([]);
    expect(skillDraftToInput(draft)).toEqual({
      group: 'player', id: 'melee-attack-fusion', displayName: 'Fusion', visualKey: 'melee-attack-fusion',
      descriptionParams: { turns: 'skill.skillDelay' }, activationType: 'single',
      duration: { type: 'cooldown', turns: 2 },
      levels: [{ skillPointCost: 5, requiredInfluencePoints: 15, effects: {} }],
    });
  });

  it('vérifie les variables des textes saisis à la création', () => {
    expect(skillTextProblem('Gain {percent} %', ['percent'])).toBeUndefined();
    expect(skillTextProblem('Gain 10 %', ['percent'])).toContain('{percent}');
    expect(skillTextProblem('Name {x}', [])).toBe('Aucune variable attendue dans ce texte.');
    expect(skillTextProblem('Gain {percent', ['percent'])).toContain('{nom}');
    const draft = { ...emptySkillDraft('pawn'), descriptionParams: [{ name: 'percent', source: 'x' }] };
    expect(skillTextsProblems({ englishName: 'Wall', englishDescription: 'Absorbs damage.', frenchDescription: '' }, draft))
      .toEqual([{ field: 'texts.englishDescription', message: 'Variables attendues : {percent}' }]);
  });
});
