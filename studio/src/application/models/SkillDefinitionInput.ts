import type { PawnSkillEffect, PawnSkillTriggerPhase, PlayerSkillEffect } from '@game-data/domain';

/** Variable name in the description text -> value source, e.g. `percent -> pawn.implicitSkillParams.heavyChargePercent`. */
export type SkillDescriptionParams = Readonly<Record<string, string>>;

interface SkillDefinitionBase {
  id: string;
  displayName: string;
  visualKey: string;
  descriptionParams: SkillDescriptionParams;
}

export interface PawnSkillLevelInput {
  skillPointCost?: number;
  requiredInfluencePoints?: number;
  implicitSkillParams: Readonly<Partial<Record<PawnSkillEffect, number>>>;
}

/** Level numbers are derived from the position in `levels`. */
export interface PawnSkillDefinitionInput extends SkillDefinitionBase {
  group: 'pawn';
  triggerPhase: PawnSkillTriggerPhase;
  /** Left undefined only for legacy entries that never declared it. */
  activationType?: 'single' | 'progressive';
  charge: boolean;
  chargeBonusPercent?: number;
  levels: readonly PawnSkillLevelInput[];
}

export interface PlayerSkillLevelInput {
  skillPointCost: number;
  requiredInfluencePoints: number;
  effects: Readonly<Partial<Record<PlayerSkillEffect, number>>>;
  /** Text specific to this level. Its key is generated on first use, then kept. */
  ownDescription?: { descriptionParams: SkillDescriptionParams };
}

export interface PlayerSkillDefinitionInput extends SkillDefinitionBase {
  group: 'player';
  activationType: 'single' | 'progressive';
  /** Single skills only: permanent effect, or reactivation delay in turns. Progressive skills are permanent. */
  duration?: { type: 'permanent' } | { type: 'cooldown'; turns: number };
  levels: readonly PlayerSkillLevelInput[];
}

export type SkillDefinitionInput = PawnSkillDefinitionInput | PlayerSkillDefinitionInput;
