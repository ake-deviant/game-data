import type { SkillDefinitionInput } from '@game-data/application';
import {
  descriptionParameterPattern,
  isValidSkillId,
  pawnSkillEffectRules,
  pawnSkillTriggerPhases,
  playerSkillEffectRules,
  skillEffectProblem,
  skillIdMaxLength,
  type SkillEffectRule,
} from '@game-data/domain';
import {
  SkillAlreadyExistsError,
  SkillCatalogConflictError,
  SkillCatalogValidationError,
  SkillNotFoundError,
  type JsonSkillCatalogRepository,
} from '@game-data/infrastructure';
import { z } from 'zod';
import { SkillInUseError } from './SkillUsage.ts';

const maximumLevels = 20;
const skillId = z.string().max(skillIdMaxLength)
  .refine(isValidSkillId, 'Identifiant invalide : lettres, chiffres et tirets uniquement (ex. melee-attack-fusion).');
const displayName = z.string().trim().min(1, 'Indiquez un nom.').max(120);
const visualKey = z.string().trim().min(1, 'Indiquez une clé visuelle.').max(120).regex(/^\S+$/, 'La clé visuelle ne contient pas d’espace.');
const cost = z.number().int('Indiquez un nombre entier.').nonnegative('Indiquez une valeur positive ou nulle.');
const descriptionParams = z.record(
  z.string().regex(descriptionParameterPattern, 'Nom de variable invalide : une lettre, puis lettres, chiffres ou _.'),
  z.string().trim().min(1, 'Choisissez la valeur affichée.').max(200),
).refine(params => Object.keys(params).length <= 20, 'Vingt variables au plus.');

function effects<T extends Record<string, SkillEffectRule>>(rules: T) {
  return z.strictObject(Object.fromEntries(Object.entries(rules).map(([key, rule]) => [key, z.number().superRefine((value, ctx) => {
    const problem = skillEffectProblem(rule, value);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  }).optional()])) as { [K in keyof T]: z.ZodOptional<z.ZodNumber> });
}

const pawnSkill = z.strictObject({
  group: z.literal('pawn'),
  id: skillId,
  displayName,
  visualKey,
  descriptionParams,
  triggerPhase: z.enum(pawnSkillTriggerPhases),
  activationType: z.enum(['single', 'progressive']).optional(),
  charge: z.boolean(),
  chargeBonusPercent: z.number().nonnegative().max(100).optional(),
  levels: z.array(z.strictObject({
    skillPointCost: cost.optional(),
    requiredInfluencePoints: cost.optional(),
    implicitSkillParams: effects(pawnSkillEffectRules),
  })).min(1).max(maximumLevels),
}).superRefine((skill, ctx) => {
  if (skill.activationType !== 'progressive' && skill.levels.length !== 1) {
    ctx.addIssue({ code: 'custom', path: ['levels'], message: 'Une compétence à niveau unique a exactement un niveau.' });
  }
  skill.levels.forEach((level, index) => {
    if ((level.skillPointCost === undefined) !== (level.requiredInfluencePoints === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['levels', index], message: 'Renseignez le coût et le seuil d’influence ensemble, ou aucun des deux.' });
    }
    if (skill.activationType === 'progressive' && !Object.keys(level.implicitSkillParams).length) {
      ctx.addIssue({ code: 'custom', path: ['levels', index], message: 'Chaque niveau d’une compétence progressive règle au moins un effet.' });
    }
  });
});

const playerSkill = z.strictObject({
  group: z.literal('player'),
  id: skillId,
  displayName,
  visualKey,
  descriptionParams,
  activationType: z.enum(['single', 'progressive']),
  duration: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('permanent') }),
    z.strictObject({ type: z.literal('cooldown'), turns: z.number().int().positive('Indiquez au moins un tour.').max(99) }),
  ]).optional(),
  levels: z.array(z.strictObject({
    skillPointCost: cost,
    requiredInfluencePoints: cost,
    effects: effects(playerSkillEffectRules),
    ownDescription: z.strictObject({ descriptionParams }).optional(),
  })).min(1).max(maximumLevels),
}).superRefine((skill, ctx) => {
  if (skill.activationType === 'single') {
    if (skill.levels.length !== 1) ctx.addIssue({ code: 'custom', path: ['levels'], message: 'Une compétence à niveau unique a exactement un niveau.' });
    if (!skill.duration) ctx.addIssue({ code: 'custom', path: ['duration'], message: 'Choisissez une durée : permanente ou réactivable.' });
    if (skill.levels.some(level => level.ownDescription)) {
      ctx.addIssue({ code: 'custom', path: ['levels'], message: 'Les descriptions par niveau sont réservées aux compétences progressives.' });
    }
  } else if (skill.duration) {
    ctx.addIssue({ code: 'custom', path: ['duration'], message: 'Une compétence progressive est toujours permanente.' });
  }
});

const definition = z.discriminatedUnion('group', [pawnSkill, playerSkill]);
const snapshot = z.record(z.string(), z.unknown());
const createRequest = z.strictObject({ skill: definition });
const updateRequest = z.strictObject({ skill: definition, previous: snapshot });
const deleteRequest = z.strictObject({ previous: snapshot });

export interface SkillApiResponse {
  status: number;
  body: unknown;
  /** Translation keys left without a skill after a deletion. */
  releasedTranslationKeys?: readonly string[];
}

export interface SkillUsageChecks {
  checkRemoval?: (id: string, maximum: number) => Promise<void>;
  checkReferences?: (id: string) => Promise<void>;
}

function invalid(error: z.ZodError): SkillApiResponse {
  const message = error.issues.map(issue => {
    const where = issue.path.map(String).join(' › ');
    return (where ? where + ' : ' : '') + issue.message;
  }).join('\n');
  return { status: 400, body: { error: 'Compétence invalide.\n' + message } };
}

export class SkillCatalogApiHandler {
  public constructor(
    private readonly catalog: Pick<JsonSkillCatalogRepository, 'readDocument' | 'create' | 'replace' | 'delete'>,
    private readonly usage: SkillUsageChecks = {},
  ) {}

  public async handleList(): Promise<SkillApiResponse> {
    return { status: 200, body: await this.catalog.readDocument() };
  }

  public async handleCreate(input: unknown): Promise<SkillApiResponse> {
    const parsed = createRequest.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    return this.run(201, () => this.catalog.create(parsed.data.skill as SkillDefinitionInput));
  }

  public async handleUpdate(input: unknown): Promise<SkillApiResponse> {
    const parsed = updateRequest.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    return this.run(200, () => this.catalog.replace(
      parsed.data.skill as SkillDefinitionInput, parsed.data.previous, this.usage.checkRemoval,
    ));
  }

  public async handleDelete(id: string, input: unknown): Promise<SkillApiResponse> {
    const parsed = deleteRequest.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    let released: readonly string[] = [];
    const response = await this.run(200, async () => {
      released = await this.catalog.delete(id, parsed.data.previous, this.usage.checkReferences);
    });
    return response.status === 200 ? { ...response, releasedTranslationKeys: released } : response;
  }

  private async run(status: number, action: () => Promise<void>): Promise<SkillApiResponse> {
    try {
      await action();
      return { status, body: await this.catalog.readDocument() };
    } catch (error) {
      if (error instanceof SkillNotFoundError) return { status: 404, body: { error: error.message } };
      if (error instanceof SkillAlreadyExistsError || error instanceof SkillCatalogConflictError) {
        return { status: 409, body: { error: error.message } };
      }
      if (error instanceof SkillCatalogValidationError || error instanceof SkillInUseError) {
        return { status: 422, body: { error: error.message } };
      }
      throw error;
    }
  }
}
