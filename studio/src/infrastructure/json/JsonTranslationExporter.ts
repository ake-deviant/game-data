import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { TranslationBundle } from '@game-data/application';
import { writeTranslationFiles } from './writeTranslationFiles.ts';

export class JsonTranslationExporter {
  private readonly source: string;
  public constructor(source: string) { this.source = source; }

  public async publishedLanguages() {
    return (await readdir(join(this.source, 'locales')))
      .filter(file => file.endsWith('.json')).map(file => file.slice(0, -5));
  }

  public async write(bundle: TranslationBundle, destination: string) {
    const files = new Map<string, unknown>();
    for (const code of await this.publishedLanguages()) {
      const current = JSON.parse(await readFile(join(this.source, 'locales', code + '.json'), 'utf8'));
      for (const key of Object.keys(current)) {
        if (!bundle.locales[code]?.[key]) throw new Error('Clé publiée absente du Studio : ' + code + '/' + key);
      }
    }
    for (const [code, values] of Object.entries(bundle.locales))
      files.set(join(destination, 'locales', code + '.json'), values);

    // Keep the legacy displayName in sync without reconstructing the gameplay data.
    const skills = JSON.parse(await readFile(join(this.source, 'skills.json'), 'utf8'));
    for (const skill of [...skills.pawnSkillVisuals, ...skills.activablePlayerSkills]) {
      const name = bundle.locales.fr[skill.displayNameKey];
      if (!name) throw new Error('Nom français manquant pour ' + skill.id);
      skill.displayName = name;
    }
    files.set(join(destination, 'skills.json'), skills);
    files.set(join(destination, 'languages.json'), bundle.manifest);
    await writeTranslationFiles(files);
  }
}
