import { ListRecordedGames, GetRecordedGame, CompareBots, ManageSimulations, ReadAnalytics, ReadDuel, ReadParticipantNames } from '@game-data/application';
import { AnalyticsController, CampaignHistoryController, GameStatsController, GameStatsPresenter, BotComparisonController, BotComparisonPresenter, SimulationController, SimulationPresenter } from '@game-data/presentation';
import { HttpAnalyticsReader } from '../adapters/HttpAnalyticsReader';
import { HttpGameStatsReader } from '../adapters/HttpGameStatsReader';
import { HttpSimulationGateway } from '../adapters/HttpSimulationGateway';
import { HttpParticipantNamesReader } from '../adapters/HttpParticipantNamesReader';

export function gameStatsComposition() {
  const reader = new HttpGameStatsReader();
  const listGames = new ListRecordedGames(reader);
  const getGame = new GetRecordedGame(reader);
  const compareBots = new CompareBots(reader);

  const statsPresenter = new GameStatsPresenter();
  const analyticsReader = new HttpAnalyticsReader();
  const analytics = new ReadAnalytics(analyticsReader);
  const statsController = new GameStatsController(listGames, getGame, statsPresenter, new ReadDuel(analyticsReader, reader, analytics));

  const comparisonPresenter = new BotComparisonPresenter();
  const comparisonController = new BotComparisonController(compareBots, listGames, comparisonPresenter);

  const simulationPresenter = new SimulationPresenter();
  const simulationController = new SimulationController(new ManageSimulations(new HttpSimulationGateway()), simulationPresenter);

  const historyController = new CampaignHistoryController(listGames);
  const analyticsController = new AnalyticsController(analytics, historyController);
  const participantNames = new ReadParticipantNames(new HttpParticipantNamesReader());
  return { statsController, statsPresenter, participantNames, comparisonController, comparisonPresenter, simulationController, simulationPresenter, analyticsController, historyController };
}
