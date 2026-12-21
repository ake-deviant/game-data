import { textProblem, TranslationProblem, type TranslationCatalogData } from '@game-data/domain';
import type { SkillCatalogRepository } from '../ports/SkillCatalogRepository.ts';
import { SkillLocalizationValidator } from '../services/SkillLocalizationValidator.ts';

export interface TranslationBundle {
  manifest: { defaultLanguage: 'en'; languages: TranslationCatalogData['languages'] };
  locales: Record<string, Record<string, string>>;
}

export class CompileTranslations {
  private readonly skills: SkillCatalogRepository;
  public constructor(skills: SkillCatalogRepository) { this.skills = skills; }

  public async execute(data: TranslationCatalogData, mode: 'preview' | 'export', extraLanguages: string[] = []) {
    const requested = new Set(['en', 'fr', ...extraLanguages]);
    const languages = data.languages.filter(({ code }) => requested.has(code));
    if (languages.length !== requested.size) throw new TranslationProblem('Langue demandée absente du Studio.');
    const result: TranslationBundle = { manifest: { defaultLanguage: 'en', languages }, locales: {} };
    const skills = await this.skills.findAll();
    const issues: string[] = [];
    for (const { code } of languages) {
      const values: Record<string, string> = {};
      for (const entry of data.entries) {
        const cell = entry.texts[code];
        const problem = !cell?.value.trim() ? 'texte vide' : textProblem(entry, cell.value)
          ?? (mode === 'export' && !cell.reviewed ? 'à relire' : undefined);
        if (problem) issues.push(code + ' · ' + entry.key + ' · ' + problem);
        else values[entry.key] = cell.value;
      }
      result.locales[code] = values;
    }
    if (issues.length) throw new TranslationProblem(issues.length + ' texte(s) à vérifier dans le Studio.\n'
      + issues.slice(0, 8).join('\n'));
    const validator = new SkillLocalizationValidator();
    for (const values of Object.values(result.locales)) validator.validate(skills, values);
    return result;
  }
}
