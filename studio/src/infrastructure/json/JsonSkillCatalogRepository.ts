import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import {
  SkillLocalizationValidator,
  type SkillCatalogRepository,
  type SkillDefinitionInput,
} from '@game-data/application';
import {
  ActivablePlayerSkill,
  PawnSkill,
  SkillId,
  descriptionParameterPattern,
  isValidSkillId,
  pawnSkillEffectRules,
  pawnSkillTriggerPhases,
  playerSkillEffectRules,
  skillLevelDescriptionKey,
  skillTextKeys,
  type Skill,
  type SkillEffectRule,
} from '@game-data/domain';
import { z } from 'zod';

function effectSchema(rule: SkillEffectRule) {
  const number = rule.integer ? z.number().int() : z.number();
  return rule.percent ? number.positive().max(100) : number.nonnegative();
}

function effectsShape<T extends Record<string, SkillEffectRule>>(rules: T) {
  return Object.fromEntries(Object.entries(rules).map(([key, rule]) => [key, effectSchema(rule).optional()])) as {
    [K in keyof T]: z.ZodOptional<z.ZodNumber>;
  };
}

const descriptionParamsSchema = z.record(z.string().regex(descriptionParameterPattern), z.string().min(1));

const skillBaseSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  displayNameKey: z.string().min(1),
  descriptionKey: z.string().min(1),
  descriptionParams: descriptionParamsSchema,
  visualKey: z.string().min(1),
});

const documentSchema = z.object({
  pawnSkillVisuals: z.array(skillBaseSchema.extend({
    triggerPhase: z.enum(pawnSkillTriggerPhases),
    chargeBonusPercent: z.number().optional(),
    kind: z.literal('charge').optional(),
    activationType: z.enum(['single', 'progressive']).optional(),
    levels: z.array(z.object({
      level: z.number().int().positive(), skillPointCost: z.number().nonnegative().optional(), requiredInfluencePoints: z.number().nonnegative().optional(),
      implicitSkillParams: z.object(effectsShape(pawnSkillEffectRules)).strict().optional().transform(params => params ?? {}),
    })).min(1).optional(),
  }).superRefine((skill, ctx) => {
    if ((skill.activationType === 'progressive' && !skill.levels?.length)
      || (skill.activationType !== 'progressive' && skill.levels !== undefined && skill.levels.length !== 1)
      || skill.levels?.some((level, index) => level.level !== index + 1
        || ((level.skillPointCost === undefined) !== (level.requiredInfluencePoints === undefined))
        || (skill.activationType === 'progressive' && !Object.keys(level.implicitSkillParams).length))) {
      ctx.addIssue({ code: 'custom', message: 'Invalid pawn skill progression' });
    }
  })),
  activablePlayerSkills: z.array(skillBaseSchema.extend({
    activationType: z.enum(['single', 'progressive']).optional(),
    levels: z.array(z.object({
      level: z.number().int().positive(),
      skillPointCost: z.number().nonnegative(),
      requiredInfluencePoints: z.number().nonnegative(),
      ...effectsShape(playerSkillEffectRules),
      descriptionKey: z.string().min(1).optional(),
      descriptionParams: descriptionParamsSchema.optional(),
    })).min(1).optional(),
    skillPointCost: z.number().nonnegative().optional(),
    skillDelay: z.number().nullable().optional(),
    requiredInfluencePoints: z.number().nonnegative().optional(),
    delayIllimited: z.boolean().optional(),
    freeWallDestructs: z.number().optional(),
    movementCost: z.number().optional(),
    extraPawnSlots: z.number().optional(),
  }).superRefine((skill, ctx) => {
    if (skill.activationType === 'progressive') {
      if (!skill.levels?.length || skill.skillPointCost !== undefined || skill.requiredInfluencePoints !== undefined || skill.delayIllimited !== true) {
        ctx.addIssue({ code: 'custom', message: 'Progressive skills require levels and permanent duration, with costs on levels only' });
      }
      skill.levels?.forEach((level, index) => {
        if (skill.id === 'defense-upgrade' && (level.defensePowerPerLevelBonus ?? 0) + (level.maxDefenseLevelBonus ?? 0) <= 0) {
          ctx.addIssue({ code: 'custom', message: 'Defense upgrade requires a positive bonus', path: ['levels', index] });
        }
        if (level.level !== index + 1 || (skill.id === 'free-recruits' && level.freeRecruitThresholdReduction === undefined)
          || (skill.id === 'expand-pawn-capacity' && level.extraPawnSlots === undefined)) {
          ctx.addIssue({ code: 'custom', message: 'Invalid skill level', path: ['levels', index] });
        }
      });
    } else if (skill.levels ? skill.levels.length !== 1 || skill.levels[0].level !== 1
      : skill.skillPointCost === undefined || skill.requiredInfluencePoints === undefined) {
      ctx.addIssue({ code: 'custom', message: 'Single skills require one level with costs' });
    }
  })),
}).superRefine((document, ctx) => {
  const seen = new Set<string>();
  for (const [group, skills] of [['pawnSkillVisuals', document.pawnSkillVisuals], ['activablePlayerSkills', document.activablePlayerSkills]] as const) {
    skills.forEach((skill, index) => {
      if (seen.has(skill.id)) ctx.addIssue({ code: 'custom', message: `Duplicate skill id '${skill.id}'`, path: [group, index, 'id'] });
      seen.add(skill.id);
    });
  }
});

export type SkillCatalogDocument = z.infer<typeof documentSchema>;
type SkillGroup = 'pawnSkillVisuals' | 'activablePlayerSkills';
type RawEntry = Record<string, unknown>;
type RawDocument = Record<SkillGroup, RawEntry[]>;

export class SkillNotFoundError extends Error {}
export class SkillAlreadyExistsError extends Error {}
/** The skill changed since the editor loaded it. */
export class SkillCatalogConflictError extends Error {}
export class SkillCatalogValidationError extends Error {}

const pawnEntryKeys = new Set(['id', 'displayName', 'visualKey', 'triggerPhase', 'displayNameKey', 'descriptionKey',
  'descriptionParams', 'activationType', 'kind', 'chargeBonusPercent', 'levels']);
const playerEntryKeys = new Set(['id', 'displayName', 'visualKey', 'skillDelay', 'delayIllimited', 'displayNameKey',
  'descriptionKey', 'descriptionParams', 'activationType', 'levels', 'skillPointCost', 'requiredInfluencePoints',
  'freeWallDestructs', 'movementCost', 'extraPawnSlots']);
const pawnLevelKeys = new Set(['level', 'skillPointCost', 'requiredInfluencePoints', 'implicitSkillParams']);
const playerLevelKeys = new Set(['level', 'skillPointCost', 'requiredInfluencePoints', ...Object.keys(playerSkillEffectRules),
  'descriptionKey', 'descriptionParams']);
const pawnEffectKeys = new Set(Object.keys(pawnSkillEffectRules));

function isRecord(value: unknown): value is RawEntry {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Applies `next` over `previous`, keeping the previous key order so diffs stay readable.
 * A new key is placed after the key preceding it in `next`. Managed keys absent from `next`
 * are removed; keys this editor does not manage are kept untouched.
 */
function merge(previous: unknown, next: RawEntry, managed: ReadonlySet<string>): RawEntry {
  if (!isRecord(previous)) return next;
  const order = Object.keys(previous).filter(key => Object.hasOwn(next, key) || !managed.has(key));
  let anchor = -1;
  for (const key of Object.keys(next)) {
    const index = order.indexOf(key);
    if (index >= 0) anchor = index;
    else order.splice(++anchor, 0, key);
  }
  return Object.fromEntries(order.map(key => [key, Object.hasOwn(next, key) ? next[key] : previous[key]]));
}

function defined(values: Readonly<Record<string, number | undefined>>): RawEntry {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
}

function snapshot(value: unknown): string {
  const sort = (item: unknown): unknown => Array.isArray(item) ? item.map(sort)
    : isRecord(item) ? Object.fromEntries(Object.keys(item).sort().filter(key => item[key] !== undefined).map(key => [key, sort(item[key])]))
      : item;
  return JSON.stringify(sort(value));
}

function issueMessage(document: unknown, issue: { readonly path: readonly PropertyKey[]; readonly message: string }): string {
  const [group, index, ...rest] = issue.path;
  const skills = isRecord(document) ? document[String(group)] : undefined;
  const skill = typeof index === 'number' && Array.isArray(skills) && isRecord(skills[index]) ? skills[index] : undefined;
  const where = skill ? [String(skill['id']), ...rest.map(String)].join(' › ') : issue.path.map(String).join(' › ');
  return (where ? where + ' : ' : '') + issue.message;
}

export class JsonSkillCatalogRepository implements SkillCatalogRepository {
  private readonly catalogPath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(catalogPath: string) { this.catalogPath = catalogPath; }

  public async readDocument(): Promise<SkillCatalogDocument> {
    await this.writeQueue;
    return documentSchema.parse(JSON.parse(await readFile(this.catalogPath, 'utf8')));
  }

  public create(input: SkillDefinitionInput): Promise<void> {
    return this.mutate(async raw => {
      if (!isValidSkillId(input.id)) throw new SkillCatalogValidationError('Identifiant invalide : lettres, chiffres et tirets uniquement.');
      if (this.locate(raw, input.id)) throw new SkillAlreadyExistsError(`La compétence '${input.id}' existe déjà.`);
      const group = this.groupOf(input);
      raw[group].push(this.buildEntry(input));
      return { group, id: input.id, result: undefined };
    });
  }

  /** Replaces the editable definition of a skill. `previous` is the entry as the editor read it. */
  public replace(
    input: SkillDefinitionInput,
    previous: unknown,
    checkRemoval?: (id: string, maximum: number) => Promise<void>,
  ): Promise<void> {
    return this.mutate(async (raw, document) => {
      const location = this.expect(raw, document, input.id, previous);
      if (location.group !== this.groupOf(input)) {
        throw new SkillCatalogValidationError('Une compétence de pion ne peut pas devenir une compétence joueur, ni l’inverse.');
      }
      const entry = raw[location.group][location.index];
      const levelCount = Array.isArray(entry['levels']) ? entry['levels'].length : 1;
      if (input.levels.length < levelCount) await checkRemoval?.(input.id, input.levels.length);
      raw[location.group][location.index] = this.buildEntry(input, entry);
      return { group: location.group, id: input.id, result: undefined };
    });
  }

  /** Removes a skill and returns the translation keys it used. */
  public delete(
    id: string,
    previous: unknown,
    checkReferences?: (id: string) => Promise<void>,
  ): Promise<readonly string[]> {
    return this.mutate(async (raw, document) => {
      const location = this.expect(raw, document, id, previous);
      await checkReferences?.(id);
      const skill = document[location.group][location.index];
      const levelKeys = location.group === 'activablePlayerSkills'
        ? document.activablePlayerSkills[location.index].levels?.flatMap(level => level.descriptionKey ? [level.descriptionKey] : []) ?? []
        : [];
      raw[location.group].splice(location.index, 1);
      return { result: [...new Set([skill.displayNameKey, skill.descriptionKey, ...levelKeys])] };
    });
  }

  public async findAll(): Promise<readonly Skill[]> {
    const document = await this.readDocument();
    return [
      ...document.pawnSkillVisuals.map(skill => this.toDomain('pawnSkillVisuals', skill)),
      ...document.activablePlayerSkills.map(skill => this.toDomain('activablePlayerSkills', skill)),
    ];
  }

  private toDomain(group: SkillGroup, skill: SkillCatalogDocument[SkillGroup][number]): Skill {
    return group === 'pawnSkillVisuals'
      ? new PawnSkill({ ...skill as SkillCatalogDocument['pawnSkillVisuals'][number], id: new SkillId(skill.id) })
      : new ActivablePlayerSkill({ ...skill as SkillCatalogDocument['activablePlayerSkills'][number], id: new SkillId(skill.id) });
  }

  private groupOf(input: SkillDefinitionInput): SkillGroup {
    return input.group === 'pawn' ? 'pawnSkillVisuals' : 'activablePlayerSkills';
  }

  private locate(raw: RawDocument, id: string): { group: SkillGroup; index: number } | undefined {
    for (const group of ['pawnSkillVisuals', 'activablePlayerSkills'] as const) {
      const index = raw[group].findIndex(skill => skill['id'] === id);
      if (index >= 0) return { group, index };
    }
    return undefined;
  }

  private expect(raw: RawDocument, document: SkillCatalogDocument, id: string, previous: unknown) {
    const location = this.locate(raw, id);
    if (!location) throw new SkillNotFoundError(`La compétence '${id}' n’existe plus.`);
    if (snapshot(document[location.group][location.index]) !== snapshot(previous)) {
      throw new SkillCatalogConflictError('Cette compétence a été modifiée depuis son chargement. Rechargez le catalogue.');
    }
    return location;
  }

  private buildEntry(input: SkillDefinitionInput, previous?: RawEntry): RawEntry {
    const keys = skillTextKeys(input.id);
    const previousLevels = Array.isArray(previous?.['levels']) ? previous['levels'] as unknown[] : [];
    const identity = { id: input.id, displayName: input.displayName.trim(), visualKey: input.visualKey.trim() };
    const texts = {
      displayNameKey: typeof previous?.['displayNameKey'] === 'string' ? previous['displayNameKey'] : keys.name,
      descriptionKey: typeof previous?.['descriptionKey'] === 'string' ? previous['descriptionKey'] : keys.description,
      descriptionParams: { ...input.descriptionParams },
    };

    if (input.group === 'pawn') {
      return merge(previous, {
        ...identity,
        triggerPhase: input.triggerPhase,
        ...texts,
        ...(input.activationType ? { activationType: input.activationType } : {}),
        ...(input.charge ? { kind: 'charge' } : {}),
        ...(input.chargeBonusPercent !== undefined ? { chargeBonusPercent: input.chargeBonusPercent } : {}),
        levels: input.levels.map((level, index) => {
          const old = previousLevels[index];
          const params = defined(level.implicitSkillParams);
          return merge(old, {
            level: index + 1,
            ...defined({ skillPointCost: level.skillPointCost, requiredInfluencePoints: level.requiredInfluencePoints }),
            ...(Object.keys(params).length
              ? { implicitSkillParams: merge(isRecord(old) ? old['implicitSkillParams'] : undefined, params, pawnEffectKeys) }
              : {}),
          }, pawnLevelKeys);
        }),
      }, pawnEntryKeys);
    }

    const progressive = input.activationType === 'progressive';
    const duration = progressive ? undefined : input.duration;
    return merge(previous, {
      ...identity,
      ...(duration ? { skillDelay: duration.type === 'cooldown' ? duration.turns : null } : {}),
      ...(progressive || duration?.type === 'permanent' ? { delayIllimited: true } : {}),
      ...texts,
      activationType: input.activationType,
      levels: input.levels.map((level, index) => {
        const old = previousLevels[index];
        const oldKey = isRecord(old) && typeof old['descriptionKey'] === 'string' ? old['descriptionKey'] : undefined;
        return merge(old, {
          level: index + 1,
          skillPointCost: level.skillPointCost,
          requiredInfluencePoints: level.requiredInfluencePoints,
          ...defined(level.effects),
          ...(level.ownDescription ? {
            descriptionKey: oldKey ?? skillLevelDescriptionKey(input.id, index + 1),
            descriptionParams: { ...level.ownDescription.descriptionParams },
          } : {}),
        }, playerLevelKeys);
      }),
    }, playerEntryKeys);
  }

  private mutate<T>(
    change: (raw: RawDocument, document: SkillCatalogDocument) => Promise<{ group?: SkillGroup; id?: string; result: T }>,
  ): Promise<T> {
    const write = this.writeQueue.then(async () => {
      const text = await readFile(this.catalogPath, 'utf8');
      const eol = text.includes('\r\n') ? '\r\n' : '\n';
      const raw = JSON.parse(text) as RawDocument;
      const document = documentSchema.parse(raw);
      const { group, id, result } = await change(raw, document);
      const parsed = documentSchema.safeParse(raw);
      if (!parsed.success) {
        throw new SkillCatalogValidationError(parsed.error.issues.map(issue => issueMessage(raw, issue)).join('\n'));
      }
      if (group && id) {
        const skill = parsed.data[group].find(entry => entry.id === id)!;
        try {
          new SkillLocalizationValidator().validateSources(this.toDomain(group, skill));
        } catch (error) {
          throw new SkillCatalogValidationError('Variable de description invalide : ' + (error as Error).message);
        }
      }
      const temporary = this.catalogPath + '.' + randomUUID() + '.tmp';
      try {
        // JSON strings never contain a raw line break, so only the layout changes here.
        await writeFile(temporary, JSON.stringify(raw, null, 2).replace(/\n/g, eol) + eol, { encoding: 'utf8', flag: 'wx' });
        await rename(temporary, this.catalogPath);
      } catch (error) {
        await rm(temporary, { force: true });
        throw error;
      }
      return result;
    });
    this.writeQueue = write.then(() => undefined, () => undefined);
    return write;
  }
}
