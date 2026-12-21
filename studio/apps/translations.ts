import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CompileTranslations, ManageTranslations } from '@game-data/application';
import { JsonCommanderCatalogRepository, JsonSoldierPawnDefinitionRepository, JsonCommanderPawnDefinitionRepository,
  JsonOfficerPawnDefinitionRepository, JsonTranslationExporter, JsonSkillCatalogRepository, JsonTranslationRepository } from '@game-data/infrastructure';

async function main() {
  const [mode, ...extraLanguages] = process.argv.slice(2);
  if (mode !== 'export' && mode !== 'preview') throw new Error('Choisissez preview ou export.');
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const source = join(root, 'data');
  const destination = mode === 'preview' ? join(root, 'temp', 'translations', 'data') : source;
  const store = new JsonTranslationRepository(join(root, 'studio', 'store', 'localization'));
  const skills = new JsonSkillCatalogRepository(join(source, 'skills.json'));
  const catalog = (name: string) => join(root, 'studio', 'store', 'catalog', name + '.json');
  const data = await new ManageTranslations(store, skills, {
    commanders: new JsonCommanderCatalogRepository(catalog('commanders')),
    pawns: {
      soldier: new JsonSoldierPawnDefinitionRepository(catalog('soldierPawnDefinitions')),
      officer: new JsonOfficerPawnDefinitionRepository(catalog('officerPawnDefinitions')),
      commander: new JsonCommanderPawnDefinitionRepository(catalog('commanderPawnDefinitions')),
    },
  }).list();
  const exporter = new JsonTranslationExporter(source);
  const codes = [...await exporter.publishedLanguages(), ...extraLanguages];
  const bundle = await new CompileTranslations(skills).execute(data, mode, codes);
  await exporter.write(bundle, destination);
  console.log(data.entries.length + ' clés · ' + Object.keys(bundle.locales).join(', ') + ' → ' + destination);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
