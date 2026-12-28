import { analyseDuel } from '@game-data/domain';
import type { AnalyticsReader } from '../ports/AnalyticsReader.ts';
import type { RecordedGame, GameStatsReader } from '../ports/GameStatsReader.ts';
import type { ReadAnalytics } from './ReadAnalytics.ts';

export type DuelReport =
  | { kind: 'turns'; data: ReturnType<typeof analyseDuel> }
  | { kind: 'combined'; data: Awaited<ReturnType<ReadAnalytics['insights']>> }
  | { kind: 'missing'; reason: string };

export class ReadDuel {
  private readonly journal: Pick<AnalyticsReader, 'duel'>;
  private readonly games: Pick<GameStatsReader, 'listGames'>;
  private readonly analytics: ReadAnalytics;
  public constructor(journal: Pick<AnalyticsReader, 'duel'>, games: Pick<GameStatsReader, 'listGames'>, analytics: ReadAnalytics) {
    this.journal = journal;
    this.games = games;
    this.analytics = analytics;
  }

  public async execute(game: RecordedGame): Promise<DuelReport> {
    if (game.status !== 'finished') return { kind: 'missing', reason: game.status === 'in-progress'
      ? 'Les mesures seront consultables après la fin du duel.' : 'La partie interrompue ne fournit pas de bilan complet.' };
    if (game.mode !== 'bot-vs-bot' || game.reason !== 'combat' || !game.campaignId) {
      return { kind: 'missing', reason: 'Le détail par tour concerne les combats terminés des campagnes de bots.' };
    }
    const data = await this.journal.duel(game.gameId);
    if (data === 'unavailable') return { kind: 'missing', reason: 'Aucun journal de tours disponible pour cette partie.' };
    if (data === 'unsupported') return this.singleGameSummary(game);
    if (data.gameId !== game.gameId || data.campaignId !== (game.campaignId ?? null) || data.turnCount !== game.turnCount) {
      throw new Error('Le journal reçu ne correspond pas à la partie sélectionnée.');
    }
    return { kind: 'turns', data: analyseDuel(data) };
  }

  private async singleGameSummary(game: RecordedGame): Promise<DuelReport> {
    const { campaignId, endedAt } = game;
    const reason = 'Le serveur actuel ne fournit pas le détail par tour.';
    if (!campaignId || !endedAt || game.mode !== 'bot-vs-bot' || game.reason !== 'combat') return { kind: 'missing', reason };
    // Une ligne choisie dans une série ne peut pas hériter des chiffres de toute la série.
    const page = await this.games.listGames({ campaignId, page: 1, pageSize: 2 });
    const [only] = page.items;
    if (page.total !== 1 || page.items.length !== 1 || only.gameId !== game.gameId || only.campaignId !== campaignId
      || only.status !== 'finished' || only.mode !== game.mode || only.endedAt !== endedAt) {
      return { kind: 'missing', reason: reason + ' Les chiffres de la campagne ne permettent pas d’isoler ce duel.' };
    }
    const end = Date.parse(endedAt);
    if (!Number.isFinite(end)) return { kind: 'missing', reason };
    const day = Math.floor(end / 86400000) * 86400000;
    const scope = { fromInclusive: new Date(day).toISOString(), toExclusive: new Date(day + 86400000).toISOString(), campaignId };
    const versions = await this.analytics.versions(scope);
    if (versions.items.length !== 1) return { kind: 'missing', reason: reason + ' Impossible d’identifier une version unique.' };
    const data = await this.analytics.insights({ ...scope, ...versions.items[0] });
    if (data.report.completedGames !== 1 || data.report.bots?.unpairedGames !== 1) {
      return { kind: 'missing', reason: reason + ' Les mesures ne correspondent pas à un duel unique.' };
    }
    return { kind: 'combined', data };
  }
}
