import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { readFile, readdir } from 'node:fs/promises';
import { variablesOf, validLanguageCode, pawnNameKey, commanderTextKeys } from '@game-data/domain';
import { SkillLocalizationValidator } from '../../src/application/services/SkillLocalizationValidator';
import { ProductionGameDataValidator } from '../../src/application/services/ProductionGameDataValidator';
import { JsonProductionCommanderCatalogRepository } from '../../src/infrastructure/json/JsonProductionCommanderCatalogRepository';
import { JsonSkillCatalogRepository } from '../../src/infrastructure/json/JsonSkillCatalogRepository';
import { JsonWallVisualSetCatalogRepository } from '../../src/infrastructure/json/JsonWallVisualSetCatalogRepository';
import { JsonWeaponKeyCatalogRepository } from '../../src/infrastructure/json/JsonWeaponKeyCatalogRepository';

describe('Production game-data files', () => {
  it('valide ensemble tous les fichiers du package', async () => {
    const dataPath = (fileName: string) => fileURLToPath(
      new URL(`../../../data/${fileName}`, import.meta.url),
    );
    const [commanders, skills, weaponKeys, wallVisualSets] = await Promise.all([
      new JsonProductionCommanderCatalogRepository(dataPath('commanders.json')).findAll(),
      new JsonSkillCatalogRepository(dataPath('skills.json')).findAll(),
      new JsonWeaponKeyCatalogRepository(dataPath('weaponKeys.json')).findAll(),
      new JsonWallVisualSetCatalogRepository(dataPath('wallVisualSets.json')).findAll(),
    ]);

    const validate = () => new ProductionGameDataValidator().validate(
      commanders,
      { skills, weaponKeys, wallVisualSets },
    );

    expect(validate).not.toThrow();
    const localeFiles = (await readdir(dataPath('locales'))).filter((file) => file.endsWith('.json'));
    expect(localeFiles).toContain('fr.json');
    {
      const manifest = JSON.parse(await readFile(dataPath('languages.json'), 'utf8'));
      expect(manifest.defaultLanguage).toBe('en');
      const files = manifest.languages.map(({ code, name }: { code: string; name: string }) => {
        expect(validLanguageCode(code)).toBe(true);
        expect(name.trim()).not.toBe('');
        return code + '.json';
      });
      expect(files).toContain('en.json');
      expect(files.sort()).toEqual(localeFiles.sort());
      const english = JSON.parse(await readFile(dataPath('locales/en.json'), 'utf8'));
      for (const file of localeFiles) {
        const values = JSON.parse(await readFile(dataPath(`locales/${file}`), 'utf8'));
        expect(Object.keys(values).sort()).toEqual(Object.keys(english).sort());
        for (const key of Object.keys(english))
          expect(variablesOf(values[key]), file + ' · ' + key).toEqual(variablesOf(english[key]));
        expect(values['skills.effectUnavailable']).toBeTruthy();
        for (const commander of commanders) {
          const keys = commanderTextKeys(commander.id);
          expect(commander.nameKey).toBe(keys.name);
          expect(values[keys.name]).toBeTruthy();
          if (commander.description?.trim() && !/^aucune$/i.test(commander.description.trim())) {
            expect(commander.descriptionKey).toBe(keys.description);
            expect(values[keys.description]).toBeTruthy();
          }
          for (const role of ['soldier', 'officer', 'commander'] as const) {
            for (const pawn of commander.baseStats[`${role}Pawns`]) {
              const key = pawnNameKey(role, pawn.id);
              expect(pawn.displayNameKey).toBe(key);
              expect(values[key], key).toBeTruthy();
            }
          }
        }
        if (file === 'fr.json') {
          for (const skill of skills) expect(values[skill.displayNameKey]).toBe(skill.displayName);
        }
      }
    }
    for (const file of localeFiles) {
      const catalog = JSON.parse(await readFile(dataPath(`locales/${file}`), 'utf8'));
      new SkillLocalizationValidator().validate(skills, catalog);
    }
  });
});
