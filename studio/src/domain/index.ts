export type {
  CommanderProps,
  CommanderStats,
} from './entities/Commander.ts';
export type {
  PawnImplicitSkillParams,
  PawnDefinitionStats,
} from './entities/PawnDefinition.ts';
export type { PawnColor, PawnType } from './value-objects/PawnIdentity.ts';
export type {
  ActivablePlayerSkillProps,
  PawnSkillProps,
  PawnSkillTriggerPhase,
  SkillProps,
} from './entities/Skill.ts';
export type { WallVisualSetProps } from './entities/WallVisualSet.ts';
export { Commander } from './entities/Commander.ts';
export { PawnDefinition } from './entities/PawnDefinition.ts';
export { ActivablePlayerSkill, PawnSkill, Skill } from './entities/Skill.ts';
export { WallVisualSet } from './entities/WallVisualSet.ts';
export { PawnDefinitionId } from './value-objects/PawnDefinitionId.ts';
export { PawnIdentity } from './value-objects/PawnIdentity.ts';
export { PawnStats, SoldierPawnStats } from './value-objects/PawnStats.ts';
export { PawnVisual } from './value-objects/PawnVisual.ts';
export { SkillId } from './value-objects/SkillId.ts';
export { WeaponKey } from './value-objects/WeaponKey.ts';
export { GridPalettePolicy, type GridCommanderSelection } from './services/GridPalettePolicy.ts';
export { Grid, type GridCommander } from './entities/Grid.ts';
export { PlacedPawn, type PlacedPawnProps } from './entities/PlacedPawn.ts';
export { GridPosition } from './value-objects/GridPosition.ts';
export { PawnFootprint, type GridPawnRank } from './value-objects/PawnFootprint.ts';
export { GridRuleError, type GridRuleCode } from './errors/GridRuleError.ts';
export { buildPawnSkillsFromParams } from './services/BuildPawnSkills.ts';
export * from './entities/TranslationCatalog.ts';
export * from './services/ContentTranslationKeys.ts';
export * from './services/SkillCatalogRules.ts';
export { analyseConfrontations, type Confrontation } from './services/Confrontations.ts';
export { analyseGameInsights, type GameInsights } from './services/GameInsights.ts';
export { analyseDuel, type DuelTurns, type DuelMetric } from './services/DuelPerformance.ts';
