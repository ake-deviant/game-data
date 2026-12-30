import { analyseConfrontations, analyseGameInsights } from '@game-data/domain';
import type { AnalyticsPeriod, AnalyticsReader, AnalyticsSelection, AnalyticsScope, AnalyticsVersion } from '../ports/AnalyticsReader.ts';
import type { RecordedGame } from '../ports/GameStatsReader.ts';

function checkPeriod(period: AnalyticsPeriod, expected: AnalyticsPeriod) {
  if (Date.parse(period.fromInclusive) !== Date.parse(expected.fromInclusive)
    || Date.parse(period.toExclusive) !== Date.parse(expected.toExclusive)) {
    throw new Error('La période reçue ne correspond pas à la sélection.');
  }
}

function checkSelection(report: AnalyticsVersion & { period: AnalyticsPeriod }, selection: AnalyticsSelection) {
  checkPeriod(report.period, selection);
  if (report.rulesetVersion !== selection.rulesetVersion || report.catalogVersion !== selection.catalogVersion) {
    throw new Error('Les versions reçues ne correspondent pas à la sélection.');
  }
}

export class ReadAnalytics {
  private readonly reader: AnalyticsReader;
  public constructor(reader: AnalyticsReader) {
    this.reader = reader;
  }

  public versions(scope: AnalyticsScope) {
    return this.reader.versions(scope);
  }

  public async insights(selection: AnalyticsScope & AnalyticsVersion, games?: readonly RecordedGame[]) {
    const report = await this.reader.insights(selection);
    checkSelection(report, selection);
    if (report.campaignId !== (selection.campaignId ?? null)
      || report.population !== (selection.campaignId ? 'bot-vs-bot' : 'human-vs-human')) {
      throw new Error('La population reçue ne correspond pas à la sélection.');
    }
    const { fromInclusive, toExclusive } = report.period;
    const combats = games?.filter(game => game.status === 'finished' && game.reason === 'combat');
    const matchesReport = report.campaignId && combats?.length === report.completedGames && combats.every(game => {
      const end = Date.parse(game.endedAt ?? '');
      return game.campaignId === report.campaignId && game.mode === 'bot-vs-bot'
        && end >= Date.parse(fromInclusive) && end < Date.parse(toExclusive);
    });
    return { report, ...analyseGameInsights(report, matchesReport ? combats : undefined) };
  }

  public async journeys(period: AnalyticsPeriod) {
    const report = await this.reader.journeys(period);
    checkPeriod(report.period, period);
    if (report.items.reduce((sum, item) => sum + item.events, 0) !== report.receivedEvents
      || report.incompleteAttempts > report.receivedEvents
      || report.items.some(item => item.attempts > item.events)) {
      throw new Error('Les effectifs des parcours sont incohérents.');
    }
    return report;
  }

  public async confrontations(selection: AnalyticsSelection) {
    const data = await this.reader.confrontations(selection);
    const { report, quality, reconciliation: { facts, gameResults } } = data;
    checkSelection(report, selection);
    const rows = analyseConfrontations(report.items, quality.completeGames);
    // Deux résultats inversés peuvent se compenser dans les agrégats.
    const reconciled = quality.mismatchedGames === 0 && quality.incompleteGames === 0
      && rows.reduce((sum, row) => sum + row.winsA, 0) === facts.winsA
      && rows.reduce((sum, row) => sum + row.winsB, 0) === facts.winsB
      && rows.reduce((sum, row) => sum + row.draws, 0) === facts.draws
      && facts.winsA === gameResults.winsA && facts.winsB === gameResults.winsB
      && facts.draws === gameResults.draws && facts.interruptions === gameResults.interruptions;
    return { ...data, rows, reconciled };
  }
}
