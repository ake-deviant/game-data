import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { JsonTranslationExporter } from '../json/JsonTranslationExporter.ts';
import { linkProductionTranslations, type TranslationBundle } from '@game-data/application';
import type {
  ProductionCommanderDocument,
  ProductionGameDataProposal,
  ProductionGameDataProposalGateway,
} from '@game-data/application';

const executeFile = promisify(execFile);

export class GitProductionGameDataProposalGateway implements ProductionGameDataProposalGateway {
  private readonly repositoryPath: string;

  public constructor(repositoryPath: string) {
    this.repositoryPath = repositoryPath;
  }

  public async create(
    commanders: readonly ProductionCommanderDocument[],
    translations?: TranslationBundle,
  ): Promise<ProductionGameDataProposal> {
    if (!commanders.length && !translations) throw new Error('Proposition vide.');
    const branchName = `studio/publish-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
    const worktreePath = await mkdtemp(join(tmpdir(), 'game-data-proposal-'));
    let worktreeCreated = false;

    try {
      await this.git(['fetch', 'origin', 'main']);
      await this.git(['worktree', 'add', '-b', branchName, worktreePath, 'origin/main']);
      worktreeCreated = true;

      const dataPath = join(worktreePath, 'data');
      const exporter = new JsonTranslationExporter(dataPath);
      const paths = ['data/commanders.json', 'data/skills.json'];
      if (commanders.length) {
        await cp(join(this.repositoryPath, 'data/skills.json'), join(dataPath, 'skills.json'));
        const catalog = 'studio/store/catalog';
        await cp(join(this.repositoryPath, catalog), join(worktreePath, catalog), { recursive: true });
        paths.push(catalog);
      }

      if (translations) {
        // With no commander selection, keep the gameplay data from origin/main.
        await exporter.write(translations, dataPath, commanders.length ? commanders : undefined);
        const drafts = 'studio/store/localization';
        await cp(join(this.repositoryPath, drafts), join(worktreePath, drafts), {
          recursive: true, filter: path => !path.endsWith('.tmp'),
        });
        paths.push(drafts, 'data/languages.json', ...Object.keys(translations.locales).map(code => 'data/locales/' + code + '.json'));
      } else {
        const linked = linkProductionTranslations(commanders, await exporter.readLocales());
        await writeFile(join(dataPath, 'commanders.json'), JSON.stringify(linked, null, 2) + '\n', 'utf8');
      }
      await this.bumpPatchVersion(worktreePath);
      await this.git([
        '-C',
        worktreePath,
        'add',
        '--',
        ...paths,
        'package.json',
        'package-lock.json',
      ]);
      await this.git([
        '-C',
        worktreePath,
        '-c',
        'user.name=Game Data Studio',
        '-c',
        'user.email=studio@game-data.local',
        'commit',
        '-m',
        translations ? 'feat(data): export localized game data' : 'feat(data): propose production commanders',
      ]);
      await this.git(['-C', worktreePath, 'push', '--set-upstream', 'origin', branchName]);
      return { branchName };
    } finally {
      if (worktreeCreated) {
        await this.git(['worktree', 'remove', '--force', worktreePath]).catch(() => undefined);
      }
      await rm(worktreePath, { recursive: true, force: true });
    }
  }

  private async git(args: readonly string[]): Promise<void> {
    await executeFile('git', args, { cwd: this.repositoryPath });
  }

  private async bumpPatchVersion(worktreePath: string): Promise<void> {
    const packagePath = join(worktreePath, 'package.json');
    const lockPath = join(worktreePath, 'package-lock.json');
    const packageDocument = JSON.parse(await readFile(packagePath, 'utf8')) as {
      version: string;
    };
    const lockDocument = JSON.parse(await readFile(lockPath, 'utf8')) as {
      version: string;
      packages: Record<string, { version?: string }>;
    };
    const versionParts = packageDocument.version.split('.').map(Number);
    if (
      versionParts.length !== 3
      || versionParts.some((part) => !Number.isInteger(part) || part < 0)
    ) {
      throw new Error(`Unsupported package version '${packageDocument.version}'.`);
    }
    const nextVersion = `${versionParts[0]}.${versionParts[1]}.${versionParts[2] + 1}`;
    packageDocument.version = nextVersion;
    lockDocument.version = nextVersion;
    lockDocument.packages[''] ??= {};
    lockDocument.packages[''].version = nextVersion;
    await Promise.all([
      writeFile(packagePath, `${JSON.stringify(packageDocument, null, 2)}\n`, 'utf8'),
      writeFile(lockPath, `${JSON.stringify(lockDocument, null, 2)}\n`, 'utf8'),
    ]);
  }
}
