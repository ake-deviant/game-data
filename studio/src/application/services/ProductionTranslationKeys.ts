import { commanderTextKeys, pawnNameKey, TranslationProblem, type TranslationPawnRole } from '@game-data/domain';
import type { ProductionCommanderDocument, ProductionPawnDocument } from '../models/ProductionCommanderDocument.ts';

export function linkProductionTranslations(
  commanders: readonly ProductionCommanderDocument[],
  locales: Record<string, Record<string, string>>,
): ProductionCommanderDocument[] {
  const requireKey = (key: string) => {
    for (const [language, dictionary] of Object.entries(locales)) {
      if (!dictionary[key]?.trim())
        throw new TranslationProblem('Traduction absente : ' + language + ' · ' + key + '. Complétez et incluez les traductions.');
    }
    return key;
  };
  if (!locales.en || !locales.fr) throw new TranslationProblem('Dictionnaires anglais et français requis.');
  requireKey('skills.effectUnavailable');
  const pawn = (role: TranslationPawnRole) => (item: ProductionPawnDocument) => ({
    ...item, displayNameKey: requireKey(pawnNameKey(role, item.id)),
  });
  return commanders.map(commander => {
    const keys = commanderTextKeys(commander.id);
    const { baseStats, descriptionKey: _old, ...fields } = commander;
    const description = commander.description?.trim();
    return {
      ...fields,
      nameKey: requireKey(keys.name),
      ...(description && !/^aucune$/i.test(description) ? { descriptionKey: requireKey(keys.description) } : {}),
      baseStats: {
        ...baseStats,
        soldierPawns: baseStats.soldierPawns.map(pawn('soldier')),
        officerPawns: baseStats.officerPawns.map(pawn('officer')),
        commanderPawns: baseStats.commanderPawns.map(pawn('commander')),
      },
    };
  });
}
