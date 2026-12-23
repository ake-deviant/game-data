import {
  ActivablePlayerSkill, TranslationCatalog, commanderTextKeys, pawnNameKey, translationGroup,
  type TranslationCatalogData, type TranslationCommand, type TranslationPawnRole, type TranslationEntry,
} from '@game-data/domain';
import { TranslationConflict, type TranslationRepository } from '../ports/TranslationRepository.ts';
import type { SkillCatalogRepository } from '../ports/SkillCatalogRepository.ts';
import type { CommanderCatalogRepository } from '../ports/CommanderCatalogRepository.ts';
import type { PawnDefinitionRepository } from '../ports/PawnDefinitionRepository.ts';

interface Sources {
  commanders: Pick<CommanderCatalogRepository, 'findAll'>;
  pawns: Record<TranslationPawnRole, Pick<PawnDefinitionRepository, 'findAll'>>;
}
type Reference = Pick<TranslationEntry, 'key' | 'context' | 'variables'>;
type Rename = { role: TranslationPawnRole; previousId: string; id: string };

export class ManageTranslations {
  private readonly store: TranslationRepository;
  private readonly skills: SkillCatalogRepository;
  private readonly sources?: Sources;

  public constructor(store: TranslationRepository, skills: SkillCatalogRepository, sources?: Sources) {
    this.store = store;
    this.skills = skills;
    this.sources = sources;
  }

  public async list() {
    const [data, references] = await Promise.all([this.store.read(), this.references()]);
    this.include(data, references);
    return data;
  }

  public async change(revision: number, command: TranslationCommand) {
    const references = await this.references();
    return this.store.update(revision, data => {
      this.include(data, references);
      new TranslationCatalog(data).apply(command);
    });
  }

  // Catalog writes are independent of publication. A missed synchronization is recoverable on the next read.
  public async synchronize(rename?: Rename) {
    for (let attempt = 0; ; attempt++) {
      const [data, references] = await Promise.all([this.store.read(), this.references()]);
      if (!this.include(data, references, rename)) return data;
      try {
        return await this.store.update(data.revision, current => {
          this.include(current, references, rename);
          current.revision++;
        });
      } catch (error) {
        if (!(error instanceof TranslationConflict) || attempt >= 2) throw error;
      }
    }
  }

  /** Removes the given keys once nothing in the catalogs refers to them anymore, e.g. after a skill deletion. */
  public async forget(keys: readonly string[]) {
    for (let attempt = 0; ; attempt++) {
      const [data, references] = await Promise.all([this.store.read(), this.references()]);
      const referenced = new Set(references.map(ref => ref.key));
      const obsolete = new Set(keys.filter(key => !referenced.has(key)));
      if (!data.entries.some(entry => obsolete.has(entry.key))) return data;
      try {
        return await this.store.update(data.revision, current => {
          current.entries = current.entries.filter(entry => !obsolete.has(entry.key));
          current.revision++;
        });
      } catch (error) {
        if (!(error instanceof TranslationConflict) || attempt >= 2) throw error;
      }
    }
  }

  private async references(): Promise<Reference[]> {
    const refs = new Map<string, Reference>();
    const add = (key: string, context: string, params: Readonly<Record<string, string>> = {}) => {
      translationGroup(key);
      if (!refs.has(key)) refs.set(key, { key, context, variables: Object.keys(params).sort() });
    };
    for (const skill of await this.skills.findAll()) {
      const prefix = (skill instanceof ActivablePlayerSkill ? 'Joueur' : 'Pion') + ' · ' + skill.id.value + ' · ';
      add(skill.displayNameKey, prefix + 'Nom');
      add(skill.descriptionKey, prefix + 'Description', skill.descriptionParams);
      if (skill instanceof ActivablePlayerSkill) {
        for (const level of skill.levels) {
          if (level.descriptionKey)
            add(level.descriptionKey, prefix + 'Niveau ' + level.level, level.descriptionParams ?? skill.descriptionParams);
        }
      }
    }
    if (this.sources) {
      for (const commander of await this.sources.commanders.findAll()) {
        const keys = commanderTextKeys(commander.id);
        const context = 'Commandant · ' + commander.name + ' (' + commander.id + ') · ';
        add(keys.name, context + 'Nom');
        const description = commander.description?.trim();
        if (description && !/^aucune$/i.test(description)) add(keys.description, context + 'Description · ' + description);
      }
      const labels = { soldier: 'Soldat', officer: 'Officier', commander: 'Général' };
      for (const role of Object.keys(this.sources.pawns) as TranslationPawnRole[]) {
        for (const { identity } of await this.sources.pawns[role].findAll()) {
          const id = identity.id.value;
          const name = identity.displayName && identity.displayName !== id ? ' · ' + identity.displayName : '';
          add(pawnNameKey(role, id), labels[role] + ' · ' + id + name);
        }
      }
    }
    return [...refs.values()];
  }

  private include(data: TranslationCatalogData, references: Reference[], rename?: Rename) {
    const entries = new Map(data.entries.map(entry => [entry.key, entry]));
    let changed = false;
    for (const ref of references) {
      const entry = entries.get(ref.key);
      if (!entry) {
        const old = rename && ref.key === pawnNameKey(rename.role, rename.id)
          ? entries.get(pawnNameKey(rename.role, rename.previousId)) : undefined;
        data.entries.push({ ...ref, texts: old ? structuredClone(old.texts) : {} });
        changed = true;
      } else if (entry.context !== ref.context || entry.variables.join() !== ref.variables.join()) {
        if (entry.variables.join() !== ref.variables.join()) {
          for (const text of Object.values(entry.texts)) {
            text.reviewed = false;
            text.version++;
          }
        }
        entry.context = ref.context;
        entry.variables = ref.variables;
        changed = true;
      }
    }
    return changed;
  }
}
