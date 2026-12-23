import type {
  PawnSkillDefinitionInput,
  PlayerSkillDefinitionInput,
  SkillDefinitionInput,
} from '@game-data/application';
import {
  descriptionParameterPattern,
  isValidSkillId,
  pawnSkillEffectRules,
  pawnSkillTriggerPhases,
  playerSkillEffectRules,
  skillEffectProblem,
  variablesOf,
  type PawnSkillTriggerPhase,
  type SkillEffectRule,
} from '@game-data/domain';

/* ---------- Catalog as served by GET /api/catalog/skills ---------- */

export interface SkillCatalogLevel {
  level: number;
  skillPointCost?: number;
  requiredInfluencePoints?: number;
  implicitSkillParams?: Readonly<Record<string, number>>;
  descriptionKey?: string;
  descriptionParams?: Readonly<Record<string, string>>;
  [key: string]: unknown;
}

export interface SkillCatalogEntry {
  id: string;
  displayName: string;
  displayNameKey: string;
  descriptionKey: string;
  descriptionParams: Readonly<Record<string, string>>;
  visualKey: string;
  triggerPhase?: PawnSkillTriggerPhase;
  kind?: 'charge';
  chargeBonusPercent?: number;
  activationType?: 'single' | 'progressive';
  skillDelay?: number | null;
  delayIllimited?: boolean;
  levels?: readonly SkillCatalogLevel[];
  [key: string]: unknown;
}

export interface SkillCatalogData {
  pawnSkillVisuals: readonly SkillCatalogEntry[];
  activablePlayerSkills: readonly SkillCatalogEntry[];
}

export type SkillGroup = 'pawn' | 'player';

export function skillEntries(catalog: SkillCatalogData, group: SkillGroup): readonly SkillCatalogEntry[] {
  return group === 'pawn' ? catalog.pawnSkillVisuals : catalog.activablePlayerSkills;
}

export function findSkill(catalog: SkillCatalogData, id: string): { group: SkillGroup; entry: SkillCatalogEntry } | undefined {
  const pawn = catalog.pawnSkillVisuals.find(entry => entry.id === id);
  if (pawn) return { group: 'pawn', entry: pawn };
  const player = catalog.activablePlayerSkills.find(entry => entry.id === id);
  return player ? { group: 'player', entry: player } : undefined;
}

/* ---------- Labels ---------- */

export const triggerPhaseLabels: Record<PawnSkillTriggerPhase, { label: string; hint: string }> = {
  spawn: { label: 'Apparition', hint: 'Quand le pion arrive sur la grille.' },
  decrement: { label: 'Décrément', hint: 'À chaque décompte du pion.' },
  movePhase: { label: 'Phase de mouvement', hint: 'Pendant la préparation des mouvements.' },
  attack: { label: 'Attaque', hint: 'Au moment de l’attaque.' },
};

export const activationLabels = {
  single: { label: 'Niveau unique', hint: 'Un seul niveau, effet fixe.' },
  progressive: { label: 'Progressive', hint: 'Plusieurs niveaux achetés l’un après l’autre.' },
  legacy: { label: 'Non précisé', hint: 'Ancienne entrée sans type : niveau unique attribué d’office.' },
} as const;

const effectLabels: Record<string, string> = {
  powerBonusPerDecrement: 'Bonus de puissance par décrément',
  columnPowerBonusPerDecrement: 'Bonus de puissance de colonne par décrément',
  spBonusPerLiaison: 'SP gagnés par liaison',
  spBonusPerAttackPawn: 'SP gagnés par pion d’attaque',
  freeWallDestructsOnDecrement: 'Destructions de défenses gratuites au décrément',
  liaisonBonusPercent: 'Bonus de liaison (%)',
  targetedShotBonusPercent: 'Tir ciblé (%)',
  heavyChargePercent: 'Charge lourde (%)',
  penetratingChargePercent: 'Charge pénétrante (%)',
  spGrowthBonus: 'Croissance des SP',
  frontlineDamageAbsorptionPercent: 'Absorption des dégâts de la frontline (%)',
  solarCounterPercent: 'Contre solaire : esquive et riposte (%)',
  freeRecruitThresholdReduction: 'Réduction du seuil de recrues gratuites',
  extraPawnSlots: 'Places de pion supplémentaires',
  freeWallDestructs: 'Destructions de défenses',
  movementCost: 'Coût en mouvements',
  defensePowerPerLevelBonus: 'Bonus de puissance des défenses par niveau',
  maxDefenseLevelBonus: 'Bonus au niveau maximal des défenses',
  skillPointCost: 'Coût en SP',
  requiredInfluencePoints: 'Seuil d’influence',
  skillDelay: 'Délai de réactivation',
  chargeBonusPercent: 'Bonus de charge (%)',
};

export function skillFieldLabel(key: string): string {
  return effectLabels[key] ?? key;
}

export interface SkillEffectOption {
  key: string;
  label: string;
  rule: SkillEffectRule;
}

export function skillEffectOptions(group: SkillGroup): readonly SkillEffectOption[] {
  const rules: Record<string, SkillEffectRule> = group === 'pawn' ? pawnSkillEffectRules : playerSkillEffectRules;
  return Object.entries(rules).map(([key, rule]) => ({ key, label: skillFieldLabel(key), rule }));
}

function effectRule(group: SkillGroup, key: string): SkillEffectRule | undefined {
  const rules: Record<string, SkillEffectRule> = group === 'pawn' ? pawnSkillEffectRules : playerSkillEffectRules;
  return Object.hasOwn(rules, key) ? rules[key] : undefined;
}

/** Short facts shown in the skill list. */
export function skillSummary(entry: SkillCatalogEntry, group: SkillGroup) {
  const levels = entry.levels?.length ?? 1;
  const mode = entry.activationType === 'progressive' ? 'Progressive · ' + levels + ' niv.'
    : entry.activationType === 'single' ? 'Niveau unique' : 'Non précisé';
  const timing = group === 'pawn'
    ? (entry.triggerPhase ? triggerPhaseLabels[entry.triggerPhase].label : '—')
    : entry.activationType === 'progressive' || entry.delayIllimited ? 'Permanente'
      : typeof entry.skillDelay === 'number' ? 'Réactivable · ' + entry.skillDelay + ' t.' : 'Activable';
  return { mode, timing, charge: entry.kind === 'charge' };
}

/* ---------- Draft ---------- */

export interface SkillEffectDraft { key: string; value: string }
export interface SkillParamDraft { name: string; source: string }

export interface SkillLevelDraft {
  skillPointCost: string;
  requiredInfluencePoints: string;
  effects: SkillEffectDraft[];
  /** Player progressive skills only. */
  ownDescription: boolean;
  descriptionParams: SkillParamDraft[];
}

export interface SkillDraft {
  group: SkillGroup;
  id: string;
  displayName: string;
  visualKey: string;
  triggerPhase: PawnSkillTriggerPhase;
  activationType: 'single' | 'progressive' | 'legacy';
  charge: boolean;
  chargeBonusPercent: string;
  duration: 'permanent' | 'cooldown';
  cooldownTurns: string;
  descriptionParams: SkillParamDraft[];
  levels: SkillLevelDraft[];
}

/** Texts typed while creating a skill. The French name is the display name. */
export interface SkillTextsDraft {
  englishName: string;
  englishDescription: string;
  frenchDescription: string;
}

export const emptySkillTexts: SkillTextsDraft = { englishName: '', englishDescription: '', frenchDescription: '' };

function emptyLevel(): SkillLevelDraft {
  return { skillPointCost: '', requiredInfluencePoints: '', effects: [], ownDescription: false, descriptionParams: [] };
}

export function emptySkillDraft(group: SkillGroup): SkillDraft {
  return {
    group, id: '', displayName: '', visualKey: '',
    triggerPhase: 'attack', activationType: 'single', charge: false, chargeBonusPercent: '',
    duration: 'permanent', cooldownTurns: '',
    descriptionParams: [], levels: [emptyLevel()],
  };
}

const text = (value: number | undefined | null) => typeof value === 'number' ? String(value) : '';
const params = (record: Readonly<Record<string, string>> | undefined): SkillParamDraft[] =>
  Object.entries(record ?? {}).map(([name, source]) => ({ name, source }));

export function skillToDraft(entry: SkillCatalogEntry, group: SkillGroup): SkillDraft {
  const levels = entry.levels?.length ? entry.levels : [{ level: 1 } as SkillCatalogLevel];
  return {
    group,
    id: entry.id,
    displayName: entry.displayName,
    visualKey: entry.visualKey,
    triggerPhase: entry.triggerPhase ?? 'attack',
    activationType: entry.activationType ?? (group === 'player' ? 'single' : 'legacy'),
    charge: entry.kind === 'charge',
    chargeBonusPercent: text(entry.chargeBonusPercent),
    duration: entry.delayIllimited || typeof entry.skillDelay !== 'number' ? 'permanent' : 'cooldown',
    cooldownTurns: text(entry.skillDelay),
    descriptionParams: params(entry.descriptionParams),
    levels: levels.map(level => ({
      skillPointCost: text(level.skillPointCost ?? (group === 'player' && levels.length === 1 ? entry['skillPointCost'] as number : undefined)),
      requiredInfluencePoints: text(level.requiredInfluencePoints
        ?? (group === 'player' && levels.length === 1 ? entry['requiredInfluencePoints'] as number : undefined)),
      effects: group === 'pawn'
        ? Object.entries(level.implicitSkillParams ?? {}).map(([key, value]) => ({ key, value: String(value) }))
        : Object.keys(playerSkillEffectRules).flatMap(key => {
          const value = level[key] ?? (levels.length === 1 ? entry[key] : undefined);
          return typeof value === 'number' ? [{ key, value: String(value) }] : [];
        }),
      ownDescription: group === 'player' && typeof level.descriptionKey === 'string',
      descriptionParams: params(level.descriptionParams),
    })),
  };
}

/** Keeps the visual key in step with the identifier while the author has not chosen one. */
export function withSkillId(draft: SkillDraft, id: string): SkillDraft {
  const followsId = draft.visualKey === '' || draft.visualKey === draft.id;
  return { ...draft, id, visualKey: followsId ? id : draft.visualKey };
}

export function withActivationType(draft: SkillDraft, activationType: SkillDraft['activationType']): SkillDraft {
  const levels = activationType === 'progressive' ? draft.levels : draft.levels.slice(0, 1);
  return {
    ...draft, activationType,
    levels: activationType === 'progressive' ? levels : levels.map(level => ({ ...level, ownDescription: false, descriptionParams: [] })),
  };
}

export function withAddedLevel(draft: SkillDraft): SkillDraft {
  const last = draft.levels.at(-1) ?? emptyLevel();
  const copy = structuredClone(last);
  return { ...draft, levels: [...draft.levels, { ...copy, ownDescription: false, descriptionParams: [] }] };
}

export function withoutLastLevel(draft: SkillDraft): SkillDraft {
  return draft.levels.length > 1 ? { ...draft, levels: draft.levels.slice(0, -1) } : draft;
}

/* ---------- Description variables ---------- */

export interface SkillSourceOption { value: string; label: string; field: string }

function sourceOption(prefix: string, field: string): SkillSourceOption {
  return { value: prefix + field, label: skillFieldLabel(field), field };
}

function hasEffect(level: SkillLevelDraft, key: string) {
  return level.effects.some(effect => effect.key === key && effect.value.trim() !== '');
}

/**
 * Values a description variable can display, exactly those the localization validator accepts.
 * `levelIndex` targets the text of one level (progressive player skills with their own description).
 */
export function skillSourceOptions(draft: SkillDraft, levelIndex?: number): readonly SkillSourceOption[] {
  if (draft.group === 'pawn') {
    // Pawn texts read the parameter on the pawn: an effect of this skill, or a value set on the pawn definition.
    const keys = Object.keys(pawnSkillEffectRules);
    const used = keys.filter(key => draft.levels.some(level => hasEffect(level, key)));
    return [
      ...used.map(key => sourceOption('pawn.implicitSkillParams.', key)),
      ...(draft.chargeBonusPercent.trim() !== '' ? [sourceOption('skill.', 'chargeBonusPercent')] : []),
      ...keys.filter(key => !used.includes(key)).map(key => ({
        ...sourceOption('pawn.implicitSkillParams.', key), label: skillFieldLabel(key) + ' · valeur du pion',
      })),
    ];
  }
  const costs = ['skillPointCost', 'requiredInfluencePoints'];
  if (draft.activationType !== 'progressive') {
    const first = draft.levels[0];
    return [
      ...costs.map(field => sourceOption('skill.', field)),
      ...(draft.duration === 'cooldown' ? [sourceOption('skill.', 'skillDelay')] : []),
      ...['freeWallDestructs', 'movementCost'].filter(key => first && hasEffect(first, key)).map(key => sourceOption('skill.', key)),
    ];
  }
  const levels = levelIndex === undefined
    ? draft.levels.filter(level => !level.ownDescription)
    : draft.levels.slice(levelIndex, levelIndex + 1);
  const effects = Object.keys(playerSkillEffectRules).filter(key => levels.length > 0 && levels.every(level => hasEffect(level, key)));
  return [...costs, ...effects].map(field => sourceOption('skill.', field));
}

/** Variable name proposed for a source, e.g. `heavyChargePercent`. */
export function suggestedParamName(source: string, taken: readonly string[]): string {
  const base = source.split('.').at(-1) || 'value';
  let name = base;
  for (let index = 2; taken.includes(name); index++) name = base + index;
  return name;
}

/* ---------- Validation ---------- */

export interface SkillDraftProblem { field: string; message: string }

const integerPattern = /^\d+$/;

function numberProblem(value: string, rule: SkillEffectRule): string | undefined {
  if (value.trim() === '') return 'Indiquez une valeur.';
  return skillEffectProblem(rule, Number(value));
}

function paramsProblems(
  list: readonly SkillParamDraft[], options: readonly SkillSourceOption[], field: string,
): SkillDraftProblem[] {
  const problems: SkillDraftProblem[] = [];
  list.forEach((param, index) => {
    const at = field + '.' + index;
    if (!descriptionParameterPattern.test(param.name)) {
      problems.push({ field: at + '.name', message: 'Nom de variable : une lettre, puis lettres, chiffres ou _.' });
    } else if (list.findIndex(item => item.name === param.name) !== index) {
      problems.push({ field: at + '.name', message: 'Cette variable existe déjà.' });
    }
    if (!options.some(option => option.value === param.source)) {
      problems.push({ field: at + '.source', message: options.length
        ? 'Choisissez une valeur disponible pour cette compétence.'
        : 'Aucune valeur disponible : réglez d’abord un effet ou un coût.' });
    }
  });
  return problems;
}

export function skillDraftProblems(draft: SkillDraft, takenIds: readonly string[] = []): SkillDraftProblem[] {
  const problems: SkillDraftProblem[] = [];
  const add = (field: string, message: string) => problems.push({ field, message });
  const id = draft.id.trim();
  if (!id) add('id', 'Indiquez un identifiant.');
  else if (!isValidSkillId(id)) add('id', 'Lettres, chiffres et tirets uniquement, sans tiret au début ni à la fin.');
  else if (takenIds.includes(id)) add('id', 'Cet identifiant est déjà utilisé par une autre compétence.');
  if (!draft.displayName.trim()) add('displayName', 'Indiquez le nom affiché.');
  if (!draft.visualKey.trim()) add('visualKey', 'Indiquez la clé visuelle.');
  else if (/\s/.test(draft.visualKey.trim())) add('visualKey', 'La clé visuelle ne contient pas d’espace.');

  const progressive = draft.activationType === 'progressive';
  if (!progressive && draft.levels.length !== 1) add('levels', 'Une compétence à niveau unique a exactement un niveau.');
  if (draft.group === 'pawn' && draft.chargeBonusPercent.trim() !== '') {
    const problem = numberProblem(draft.chargeBonusPercent, {});
    if (problem || Number(draft.chargeBonusPercent) > 100) add('chargeBonusPercent', problem ?? 'Au plus 100 %.');
  }
  if (draft.group === 'player' && !progressive && draft.duration === 'cooldown') {
    const turns = Number(draft.cooldownTurns);
    if (!integerPattern.test(draft.cooldownTurns.trim()) || turns < 1 || turns > 99) add('cooldownTurns', 'Indiquez un nombre de tours entre 1 et 99.');
  }

  draft.levels.forEach((level, index) => {
    const at = 'levels.' + index;
    const costs = (['skillPointCost', 'requiredInfluencePoints'] as const).map(key => [key, level[key].trim()] as const);
    for (const [key, value] of costs) {
      if (value === '' && draft.group === 'player') add(at + '.' + key, 'Obligatoire pour une compétence joueur.');
      else if (value !== '' && !integerPattern.test(value)) add(at + '.' + key, 'Indiquez un nombre entier positif.');
    }
    if (draft.group === 'pawn' && (costs[0][1] === '') !== (costs[1][1] === '')) {
      add(at + '.costs', 'Renseignez le coût et le seuil ensemble, ou laissez les deux vides.');
    }
    level.effects.forEach((effect, effectIndex) => {
      const field = at + '.effects.' + effectIndex;
      const rule = effectRule(draft.group, effect.key);
      if (!rule) add(field, 'Choisissez un effet.');
      else if (level.effects.findIndex(item => item.key === effect.key) !== effectIndex) add(field, 'Cet effet est déjà réglé sur ce niveau.');
      else {
        const problem = numberProblem(effect.value, rule);
        if (problem) add(field, problem);
      }
    });
    if (draft.group === 'pawn' && progressive && level.effects.length === 0) {
      add(at + '.effects', 'Chaque niveau d’une compétence progressive règle au moins un effet.');
    }
    if (level.ownDescription) problems.push(...paramsProblems(level.descriptionParams, skillSourceOptions(draft, index), at + '.descriptionParams'));
  });

  const usesSkillText = draft.group !== 'player' || !progressive || draft.levels.some(level => !level.ownDescription);
  if (usesSkillText) problems.push(...paramsProblems(draft.descriptionParams, skillSourceOptions(draft), 'descriptionParams'));
  else if (draft.descriptionParams.length) {
    add('descriptionParams', 'Tous les niveaux ont leur propre texte : retirez les variables de la description générale.');
  }
  return problems;
}

/** Checks a text against the variables its key expects. */
export function skillTextProblem(value: string, expected: readonly string[]): string | undefined {
  if (!value.trim()) return undefined;
  let actual: string[];
  try { actual = variablesOf(value); } catch { return 'Utilisez des variables de la forme {nom}.'; }
  const wanted = [...expected].sort();
  if (actual.join() === wanted.join()) return undefined;
  return wanted.length ? 'Variables attendues : ' + wanted.map(name => '{' + name + '}').join(', ') : 'Aucune variable attendue dans ce texte.';
}

export function skillTextsProblems(texts: SkillTextsDraft, draft: SkillDraft): SkillDraftProblem[] {
  const names = draft.descriptionParams.map(param => param.name);
  return ([
    ['englishName', skillTextProblem(texts.englishName, [])],
    ['englishDescription', skillTextProblem(texts.englishDescription, names)],
    ['frenchDescription', skillTextProblem(texts.frenchDescription, names)],
  ] as const).flatMap(([field, message]) => message ? [{ field: 'texts.' + field, message }] : []);
}

/* ---------- Conversion ---------- */

const record = (list: readonly SkillParamDraft[]) => Object.fromEntries(list.map(param => [param.name, param.source]));
const numbers = (effects: readonly SkillEffectDraft[]) =>
  Object.fromEntries(effects.filter(effect => effect.key).map(effect => [effect.key, Number(effect.value)]));
const optionalNumber = (value: string) => value.trim() === '' ? undefined : Number(value);

/** Builds the API payload. Call only once `skillDraftProblems` is empty. */
export function skillDraftToInput(draft: SkillDraft): SkillDefinitionInput {
  const base = {
    id: draft.id.trim(),
    displayName: draft.displayName.trim(),
    visualKey: draft.visualKey.trim(),
    descriptionParams: record(draft.descriptionParams),
  };
  if (draft.group === 'pawn') {
    const input: PawnSkillDefinitionInput = {
      ...base,
      group: 'pawn',
      triggerPhase: draft.triggerPhase,
      ...(draft.activationType === 'legacy' ? {} : { activationType: draft.activationType }),
      charge: draft.charge,
      ...(optionalNumber(draft.chargeBonusPercent) === undefined ? {} : { chargeBonusPercent: Number(draft.chargeBonusPercent) }),
      levels: draft.levels.map(level => ({
        ...(optionalNumber(level.skillPointCost) === undefined ? {} : { skillPointCost: Number(level.skillPointCost) }),
        ...(optionalNumber(level.requiredInfluencePoints) === undefined ? {} : { requiredInfluencePoints: Number(level.requiredInfluencePoints) }),
        implicitSkillParams: numbers(level.effects),
      })),
    };
    return input;
  }
  const progressive = draft.activationType === 'progressive';
  const input: PlayerSkillDefinitionInput = {
    ...base,
    group: 'player',
    activationType: progressive ? 'progressive' : 'single',
    ...(progressive ? {} : {
      duration: draft.duration === 'cooldown' ? { type: 'cooldown', turns: Number(draft.cooldownTurns) } : { type: 'permanent' },
    }),
    levels: draft.levels.map(level => ({
      skillPointCost: Number(level.skillPointCost),
      requiredInfluencePoints: Number(level.requiredInfluencePoints),
      effects: numbers(level.effects),
      ...(progressive && level.ownDescription ? { ownDescription: { descriptionParams: record(level.descriptionParams) } } : {}),
    })),
  };
  return input;
}

export { pawnSkillTriggerPhases };
