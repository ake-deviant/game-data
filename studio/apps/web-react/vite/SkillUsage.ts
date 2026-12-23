import { buildPawnSkillsFromParams, type PawnImplicitSkillParams } from '@game-data/domain';

/** Anything that can hold skill assignments: commanders, pawns, saved grid pawns. `label` names it in messages. */
export interface SkillOwner {
  readonly label: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export class SkillInUseError extends Error {}

function mentions(value: unknown, id: string): boolean {
  if (value === id) return true;
  if (Array.isArray(value)) return value.some(item => mentions(item, id));
  if (value && typeof value === 'object') {
    return Object.entries(value).some(([key, item]) => key === id || mentions(item, id));
  }
  return false;
}

/** Finds an owner that assigns the skill, directly or through pawn effect parameters. */
export function findSkillReference(owners: readonly SkillOwner[], id: string): SkillOwner | undefined {
  return owners.find(({ data }) => Object.entries(data).some(([key, value]) => {
    if (key === 'implicitSkillParams') {
      return !!value && typeof value === 'object' && buildPawnSkillsFromParams(value as PawnImplicitSkillParams).includes(id);
    }
    return /skill/i.test(key) && mentions(value, id);
  }));
}

/** Finds an owner whose assignment needs a level above `maximum`. */
export function findLevelReference(owners: readonly SkillOwner[], id: string, maximum: number): SkillOwner | undefined {
  const level = (levels: unknown) => {
    const value = levels && typeof levels === 'object' ? (levels as Record<string, unknown>)[id] : undefined;
    return typeof value === 'number' ? value : 0;
  };
  return owners.find(({ data }) => level(data['innateSkillLevels']) > maximum
    || level(data['maxSkillLevels']) > maximum
    || (Array.isArray(data['skills']) && data['skills'].some(skill => !!skill && typeof skill === 'object'
      && skill.id === id && Math.max(Number(skill.initialLevel) || 0, Number(skill.maxLevel) || 0) > maximum)));
}

export function createSkillUsage(owners: () => Promise<readonly SkillOwner[]>) {
  return {
    async checkRemoval(id: string, maximum: number) {
      const owner = findLevelReference(await owners(), id, maximum);
      if (owner) {
        throw new SkillInUseError(`Le niveau à supprimer est encore assigné à ${owner.label}. Ajustez cette assignation avant de supprimer le niveau.`);
      }
    },
    async checkReferences(id: string) {
      const owner = findSkillReference(await owners(), id);
      if (owner) {
        throw new SkillInUseError(`La compétence est encore utilisée par ${owner.label}. Retirez-la de ses assignations avant de la supprimer.`);
      }
    },
  };
}
