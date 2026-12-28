import type { ListRecordedGames, GetRecordedGame, GameStatsFilters, ReadDuel } from '@game-data/application';
import type { GameStatsPresenter } from '../presenters/GameStatsPresenter.ts';
import type { GameStatsPagination } from '../models/GameStatsViewModel.ts';

export class GameStatsController {
  private listVersion = 0;
  private detailVersion = 0;

  public constructor(
    private readonly listGames: Pick<ListRecordedGames, 'execute'>,
    private readonly getGame: Pick<GetRecordedGame, 'execute'>,
    private readonly presenter: GameStatsPresenter,
    private readonly duel: ReadDuel,
  ) {}

  public async load(filters: GameStatsFilters = { page: 1, pageSize: 50 }): Promise<void> {
    const version = ++this.listVersion;
    ++this.detailVersion;
    this.presenter.loadingGames(filters);
    try {
      const result = await this.listGames.execute(filters);
      if (version !== this.listVersion) return;
      const pagination: GameStatsPagination = {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
      };
      this.presenter.gamesLoaded(result.items, pagination, filters);
    } catch {
      if (version === this.listVersion) {
        this.presenter.gamesError('Impossible de charger les parties. Vérifiez que le serveur est accessible.');
      }
    }
  }

  public async select(gameId: string): Promise<void> {
    const version = ++this.detailVersion;
    this.presenter.loadingDetail();
    try {
      const game = await this.getGame.execute(gameId);
      if (version !== this.detailVersion) return;
      if (game.gameId !== gameId) throw new Error();
      this.presenter.detailLoaded(game);
      try {
        const report = await this.duel.execute(game);
        if (version === this.detailVersion) this.presenter.reportLoaded(report);
      } catch (error) {
        if (version === this.detailVersion) this.presenter.reportLoaded({ kind: 'missing',
          reason: error instanceof Error ? error.message : 'Analyse individuelle indisponible.' });
      }
    } catch {
      if (version === this.detailVersion) {
        this.presenter.detailError('Bilan indisponible. Si la partie vient de finir, actualisez l’historique dans quelques instants.');
      }
    }
  }

  public clearDetail(): void {
    ++this.detailVersion;
    this.presenter.clearDetail();
  }

  public async refresh(): Promise<void> {
    await this.load(this.presenter.getViewModel().filters);
  }
}
