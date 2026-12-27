import { ListRecordedGames, GetRecordedGame, CompareBots, ManageSimulations } from '@game-data/application';
import { GameStatsController, GameStatsPresenter, BotComparisonController, BotComparisonPresenter, SimulationController, SimulationPresenter } from '@game-data/presentation';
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

  return { statsController, statsPresenter, comparisonController, comparisonPresenter, simulationController, simulationPresenter };
}
