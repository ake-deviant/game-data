import type { PawnSkillTriggerPhase } from '../entities/Skill.ts';

/**
 * Rules shared by the skill catalog schema and the Studio editor.
 * Adding an effect the game server reads means adding it here, nowhere else.
 */
export interface SkillEffectRule {
  /** Only whole numbers are accepted. */
  readonly integer?: boolean;
  /** Strictly positive percentage, at most 100. Other effects accept any value >= 0. */
  readonly percent?: boolean;
}

export const skillIdMaxLength = 120;
const skillIdPattern = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

export function isValidSkillId(id: string): boolean {
  return id.length <= skillIdMaxLength && skillIdPattern.test(id);
}

export const descriptionParameterPattern = /^[A-Za-z][A-Za-z0-9_]*$/;

export const pawnSkillTriggerPhases = ['spawn', 'decrement', 'movePhase', 'attack'] as const satisfies readonly PawnSkillTriggerPhase[];

/** Effects stored in `levels[].implicitSkillParams` of a pawn skill. */
export const pawnSkillEffectRules = {
  powerBonusPerDecrement: {},
  columnPowerBonusPerDecrement: {},
  spBonusPerLiaison: {},
  spBonusPerAttackPawn: {},
  freeWallDestructsOnDecrement: {},
  liaisonBonusPercent: {},
  targetedShotBonusPercent: { percent: true },
  heavyChargePercent: { percent: true },
  penetratingChargePercent: { percent: true },
  spGrowthBonus: {},
  frontlineDamageAbsorptionPercent: { percent: true },
  solarCounterPercent: { percent: true },
} as const satisfies Record<string, SkillEffectRule>;

/** Effects stored directly on `levels[]` of an activable player skill. */
export const playerSkillEffectRules = {
  freeRecruitThresholdReduction: {},
  extraPawnSlots: { integer: true },
  freeWallDestructs: { integer: true },
  movementCost: { integer: true },
  defensePowerPerLevelBonus: { integer: true },
  maxDefenseLevelBonus: { integer: true },
} as const satisfies Record<string, SkillEffectRule>;

export type PawnSkillEffect = keyof typeof pawnSkillEffectRules;
export type PlayerSkillEffect = keyof typeof playerSkillEffectRules;

export function skillEffectProblem(rule: SkillEffectRule, value: number): string | undefined {
  if (!Number.isFinite(value)) return 'Indiquez un nombre.';
  if (rule.integer && !Number.isInteger(value)) return 'Indiquez un nombre entier.';
  if (rule.percent) return value > 0 && value <= 100 ? undefined : 'Indiquez un pourcentage entre 0 (exclu) et 100.';
  return value >= 0 ? undefined : 'Indiquez une valeur positive ou nulle.';
}
