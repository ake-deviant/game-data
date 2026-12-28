import type { Confrontation } from '@game-data/domain';

export interface AnalyticsPeriod {
  readonly fromInclusive: string;
  readonly toExclusive: string;
}

export interface AnalyticsVersion {
  readonly rulesetVersion: string;
  readonly catalogVersion: string;
}

export type AnalyticsSelection = AnalyticsPeriod & AnalyticsVersion;

export interface AnalyticsVersions {
  readonly items: readonly AnalyticsVersion[];
  readonly historyOnlyGames: number;
}

export interface DuelBalance {
  readonly winsA: number;
  readonly winsB: number;
  readonly draws: number;
  readonly interruptions: number;
}

export interface ConfrontationAnalysis {
  readonly report: AnalyticsVersion & {
    readonly schemaVersion: '1.0.0';
    readonly metricVersion: 'decisive-win-rate-v1';
    readonly synthetic: boolean;
    readonly generatedAt: string;
    readonly period: AnalyticsPeriod;
    readonly mode: 'online';
    readonly population: 'human-vs-human';
    readonly includedEndReasons: readonly ['combat'];
    readonly seatScope: 'both';
    readonly items: readonly Confrontation[];
  };
  readonly quality: {
    readonly completeGames: number;
    readonly incompleteGames: number;
    readonly historyOnlyGames: number;
    readonly mismatchedGames: number;
    readonly forfeits: number;
    readonly disconnects: number;
    readonly interruptions: number;
    readonly mirrors: number;
    readonly duplicates: number;
    readonly dropped: number;
    readonly pending: number;
  };
  readonly reconciliation: { readonly facts: DuelBalance; readonly gameResults: DuelBalance };
}

export interface AnalyticsReader {
  versions(period: AnalyticsPeriod): Promise<AnalyticsVersions>;
  confrontations(selection: AnalyticsSelection): Promise<ConfrontationAnalysis>;
}
