import { translationsPlugin } from './vite/translationsPlugin.ts';
import { CompileTranslations, ManageTranslations } from '@game-data/application';
import { JsonTranslationExporter, JsonTranslationRepository } from '@game-data/infrastructure';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import {
  CreateCommander,
  CreateProductionGameDataProposal,
  GenerateProductionGameData,
  ListCommanders,
  ProductionGameDataValidator,
  UpdateCommander,
} from '@game-data/application';
import { JsonCommanderCatalogRepository } from '@game-data/infrastructure';
import {
  JsonCommanderPawnDefinitionRepository,
  JsonOfficerPawnDefinitionRepository,
  JsonSoldierPawnDefinitionRepository,
  JsonProductionCommanderCatalogRepository,
  JsonSkillCatalogRepository,
  JsonWallVisualSetCatalogRepository,
  JsonWeaponKeyCatalogRepository,
  GitProductionGameDataProposalGateway,
  JsonSavedGridRepository,
} from '@game-data/infrastructure';
import { CommanderCatalogApiHandler } from './vite/CommanderCatalogApiHandler.ts';
import { PawnCatalogApiHandler } from './vite/PawnCatalogApiHandler.ts';
import { PawnApiHandler } from './vite/PawnApiHandler.ts';
import { WallVisualSetApiHandler } from './vite/WallVisualSetApiHandler.ts';
import { PublishApiHandler } from './vite/PublishApiHandler.ts';
import { commanderCatalogApiPlugin } from './vite/commanderCatalogApiPlugin.ts';
import { SavedGridApiHandler } from './vite/SavedGridApiHandler.ts';
import { SkillCatalogApiHandler } from './vite/SkillCatalogApiHandler.ts';
import { createSkillUsage } from './vite/SkillUsage.ts';
import { gameStatsProxy } from './vite/gameStatsProxy.ts';
import { gameStatsReadsProxy } from './vite/gameStatsReadsProxy.ts';
import { analyticsProxy } from './vite/analyticsProxy.ts';
import { participantsProxy } from './vite/participantsProxy.ts';

const catalogPath = fileURLToPath(
  new URL('../../store/catalog/commanders.json', import.meta.url),
);
const repository = new JsonCommanderCatalogRepository(catalogPath);
const listCommanders = new ListCommanders(repository);
const handler = new CommanderCatalogApiHandler(
  new CreateCommander(repository),
  new UpdateCommander(repository),
  listCommanders,
);
const wallVisualSetHandler = new WallVisualSetApiHandler(
  fileURLToPath(new URL('../../../data/wallVisualSets.json', import.meta.url)),
);

const soldierRepo = new JsonSoldierPawnDefinitionRepository(
  fileURLToPath(new URL('../../store/catalog/soldierPawnDefinitions.json', import.meta.url)),
);
const commanderPawnRepo = new JsonCommanderPawnDefinitionRepository(
  fileURLToPath(new URL('../../store/catalog/commanderPawnDefinitions.json', import.meta.url)),
);
const officerPawnRepo = new JsonOfficerPawnDefinitionRepository(
  fileURLToPath(new URL('../../store/catalog/officerPawnDefinitions.json', import.meta.url)),
);
const pawnHandler = new PawnCatalogApiHandler([
  { role: 'soldier', repository: soldierRepo },
  { role: 'officer', repository: officerPawnRepo },
  { role: 'commander', repository: commanderPawnRepo },
]);
const pawnApiHandler = new PawnApiHandler(soldierRepo, officerPawnRepo, commanderPawnRepo);
const productionCommanderCatalogPath = fileURLToPath(
  new URL('../../../data/commanders.json', import.meta.url),
);
const skillCatalog = new JsonSkillCatalogRepository(fileURLToPath(new URL('../../../data/skills.json', import.meta.url)));
const translations = new ManageTranslations(
  new JsonTranslationRepository(fileURLToPath(new URL('../../store/localization', import.meta.url))),
  skillCatalog,
  { commanders: repository, pawns: { soldier: soldierRepo, officer: officerPawnRepo, commander: commanderPawnRepo } },
);
const productionCommanders = new JsonProductionCommanderCatalogRepository(productionCommanderCatalogPath);
const savedGrids = new JsonSavedGridRepository(fileURLToPath(new URL('../../store/grids.json', import.meta.url)));
const skillUsage = createSkillUsage(async () => {
  const [pawns, commanders, production, grids] = await Promise.all([
    pawnHandler.handle(), listCommanders.execute(), productionCommanders.findAll(), savedGrids.findAll(),
  ]);
  const owner = (label: string, data: object) => ({ label, data: data as Record<string, unknown> });
  return [
    ...pawns.map(pawn => owner('le pion ' + pawn.id, pawn)),
    ...commanders.map(commander => owner('le commandant ' + commander.id, commander)),
    ...production.flatMap(({ id, baseStats }) => [
      owner('le commandant de production ' + id, baseStats),
      ...[...(baseStats.officerPawns ?? []), ...(baseStats.commanderPawns ?? []), ...(baseStats.soldierPawns ?? [])]
        .map(pawn => owner('le pion ' + pawn.id + ' du commandant de production ' + id, pawn)),
    ]),
    ...grids.flatMap(grid => grid.grid.pawns.map(pawn =>
      owner('la grille sauvegardée « ' + (grid.description || grid.id) + ' »', pawn))),
  ];
});
const skillCatalogHandler = new SkillCatalogApiHandler(skillCatalog, skillUsage);
const generateProductionGameData = new GenerateProductionGameData(
  repository,
  soldierRepo,
  commanderPawnRepo,
  officerPawnRepo,
  productionCommanders,
  skillCatalog,
  new JsonWeaponKeyCatalogRepository(fileURLToPath(new URL('../../../data/weaponKeys.json', import.meta.url))),
  new JsonWallVisualSetCatalogRepository(fileURLToPath(new URL('../../../data/wallVisualSets.json', import.meta.url))),
  new ProductionGameDataValidator(),
);
const repositoryPath = fileURLToPath(new URL('../../../', import.meta.url));
const publishHandler = new PublishApiHandler(
  new CreateProductionGameDataProposal(
    generateProductionGameData,
    new GitProductionGameDataProposalGateway(repositoryPath),
    async mode => {
      const exporter = new JsonTranslationExporter(fileURLToPath(new URL('../../../data/', import.meta.url)));
      return new CompileTranslations(skillCatalog).execute(
        await translations.list(), mode === 'drafts' ? 'preview' : 'export', await exporter.publishedLanguages(),
      );
    },
  ),
);
const savedGridHandler = new SavedGridApiHandler(savedGrids);

const gameStatsTarget = process.env['GAME_STATS_SERVER_URL'] ?? 'http://localhost:3000';
const simulationTarget = process.env['SIMULATION_SERVER_URL'] ?? 'http://127.0.0.1:3001';
const audioAiTarget = process.env['AUDIO_AI_SERVER_URL'] ?? 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [react(), tailwindcss(), analyticsProxy(gameStatsTarget, process.env['SBA_ANALYTICS_TOKEN']),
    participantsProxy(gameStatsTarget),
    translationsPlugin(translations), commanderCatalogApiPlugin(handler, pawnHandler, pawnApiHandler, wallVisualSetHandler, publishHandler, savedGridHandler, skillCatalogHandler, translations)],
  server: {
    host: '127.0.0.1',
    port: 5174,
    proxy: {
      '/api/game-stats/simulations': gameStatsProxy(simulationTarget, process.env['SBA_SIMULATION_TOKEN']),
      '/api/game-stats': gameStatsReadsProxy(gameStatsTarget),
      '/api/audio': {
        target: audioAiTarget,
        changeOrigin: true,
        rewrite: (path: string) => path.replace(/^\/api\/audio/, ''),
      },
    },
  },
});
