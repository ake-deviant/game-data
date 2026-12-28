import { ListRecordedGames, GetRecordedGame, CompareBots, ManageSimulations, ReadAnalytics } from '@game-data/application';
import { AnalyticsController, CampaignHistoryController, GameStatsController, GameStatsPresenter, BotComparisonController, BotComparisonPresenter, SimulationController, SimulationPresenter } from '@game-data/presentation';
import { HttpAnalyticsReader } from '../adapters/HttpAnalyticsReader';
import { HttpGameStatsReader } from '../adapters/HttpGameStatsReader';
import { HttpSimulationGateway } from '../adapters/HttpSimulationGateway';

export function gameStatsComposition() {
  const reader = new HttpGameStatsReader();
  const listGames = new ListRecordedGames(reader);
  const getGame = new GetRecordedGame(reader);
  const compareBots = new CompareBots(reader);

  const statsPresenter = new GameStatsPresenter();
  const statsController = new GameStatsController(listGames, getGame, statsPresenter);

  const comparisonPresenter = new BotComparisonPresenter();
  const comparisonController = new BotComparisonController(compareBots, listGames, comparisonPresenter);

  const simulationPresenter = new SimulationPresenter();
  const simulationController = new SimulationController(new ManageSimulations(new HttpSimulationGateway()), simulationPresenter);

  const historyController = new CampaignHistoryController(listGames);
  const analyticsController = new AnalyticsController(new ReadAnalytics(new HttpAnalyticsReader()), historyController);
  return { statsController, statsPresenter, comparisonController, comparisonPresenter, simulationController, simulationPresenter, analyticsController, historyController };
}
