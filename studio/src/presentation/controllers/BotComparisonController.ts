import type { CompareBots, ListRecordedGames, GameStatus, BotMatchup } from '@game-data/application';
import type { BotComparisonPresenter } from '../presenters/BotComparisonPresenter.ts';
import type { BotMatchesPagination } from '../models/BotComparisonViewModel.ts';

export class BotComparisonController {
  private compareVersion = 0;
  private matchesVersion = 0;

  public constructor(
    private readonly compareBots: Pick<CompareBots, 'execute'>,
    private readonly listGames: Pick<ListRecordedGames, 'execute'>,
    private readonly presenter: BotComparisonPresenter,
  ) {}

  public async compare(matchup: BotMatchup, statusFilter?: GameStatus, page = 1): Promise<void> {
    if (matchupProblem(matchup)) return;
    await Promise.all([this.loadComparison(matchup), this.loadMatches(page, statusFilter)]);
  }

  private async loadComparison(matchup: BotMatchup): Promise<void> {
    const version = ++this.compareVersion;
    this.presenter.loadingComparison(matchup);
    try {
      const result = await this.compareBots.execute(matchup);
      if (version !== this.compareVersion) return;
      this.presenter.comparisonLoaded(result);
    } catch {
      if (version === this.compareVersion) {
        this.presenter.comparisonError('Impossible de charger la comparaison. Vérifiez que le serveur est accessible.');
      }
    }
  }

  public async loadMatches(page = 1, statusFilter?: GameStatus): Promise<void> {
    const { matchup } = this.presenter.getViewModel();
    const version = ++this.matchesVersion;
    this.presenter.loadingMatches(page, statusFilter);
    try {
      const result = await this.listGames.execute({
        ...matchup,
        page,
        pageSize: 50,
        ...(statusFilter !== undefined ? { status: statusFilter } : {}),
      });
      if (version !== this.matchesVersion) return;
      const pagination: BotMatchesPagination = {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
      };
      this.presenter.matchesLoaded(result.items, pagination);
    } catch {
      if (version !== this.matchesVersion) return;
      this.presenter.matchesError('Impossible de charger les confrontations.');
    }
  }

  public async refresh(): Promise<void> {
    const { matchup, matchesPagination, matchesStatusFilter } = this.presenter.getViewModel();
    await this.compare(matchup, matchesStatusFilter, matchesPagination.page);
  }
}

export function matchupProblem({ botA, botB, commanderA, commanderB }: BotMatchup): string | undefined {
  if (!botA || !botB) return 'Renseignez les deux bots.';
  if (!!commanderA !== !!commanderB || (botA === botB && !commanderA)) {
    return 'Renseignez les deux commandants pour cette comparaison.';
  }
}
