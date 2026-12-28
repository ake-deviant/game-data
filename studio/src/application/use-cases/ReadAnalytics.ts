import { analyseConfrontations } from '@game-data/domain';
import type { AnalyticsPeriod, AnalyticsReader, AnalyticsSelection } from '../ports/AnalyticsReader.ts';

export class ReadAnalytics {
  private readonly reader: AnalyticsReader;
  public constructor(reader: AnalyticsReader) {
    this.reader = reader;
  }

  public versions(period: AnalyticsPeriod) {
    return this.reader.versions(period);
  }

  public async confrontations(selection: AnalyticsSelection) {
    const data = await this.reader.confrontations(selection);
    const { report, quality, reconciliation: { facts, gameResults } } = data;
    if (report.rulesetVersion !== selection.rulesetVersion || report.catalogVersion !== selection.catalogVersion
      || Date.parse(report.period.fromInclusive) !== Date.parse(selection.fromInclusive)
      || Date.parse(report.period.toExclusive) !== Date.parse(selection.toExclusive)) {
      throw new Error('Le bilan reçu ne correspond pas à la sélection.');
    }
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
