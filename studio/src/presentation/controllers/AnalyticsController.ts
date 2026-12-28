import type { AnalyticsPeriod, AnalyticsVersions, ReadAnalytics } from '@game-data/application';

export type DuelAnalysis = Awaited<ReturnType<ReadAnalytics['confrontations']>>;

interface AnalyticsViewModel {
  period: AnalyticsPeriod;
  status: 'idle' | 'loading' | 'ready' | 'error';
  versions?: AnalyticsVersions;
  selected?: number;
  result?: DuelAnalysis;
  error?: string;
}

function lastSevenDays(now: number): AnalyticsPeriod {
  const midnight = Math.floor(now / 86400000) * 86400000;
  return {
    fromInclusive: new Date(midnight - 6 * 86400000).toISOString(),
    toExclusive: new Date(midnight + 86400000).toISOString(),
  };
}

export class AnalyticsController {
  private generation = 0;
  private readonly listeners = new Set<() => void>();
  private model: AnalyticsViewModel = { period: lastSevenDays(Date.now()), status: 'idle' };
  private readonly analytics: ReadAnalytics;
  public constructor(analytics: ReadAnalytics) {
    this.analytics = analytics;
  }

  public getViewModel = () => this.model;
  public subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private present(model: AnalyticsViewModel) {
    this.model = model;
    this.listeners.forEach(listener => listener());
  }

  public changePeriod(period: AnalyticsPeriod) {
    ++this.generation;
    this.present({ period, status: 'idle' });
  }

  public async loadVersions() {
    const request = ++this.generation;
    const { period } = this.model;
    this.present({ period, status: 'loading' });
    try {
      const versions = await this.analytics.versions(period);
      if (request === this.generation) this.present({ period, status: 'ready', versions });
    } catch (error) {
      if (request === this.generation) this.present({ period, status: 'error', error: message(error) });
    }
  }

  public async select(index: number) {
    const { period, versions } = this.model;
    const version = versions?.items[index];
    if (!version) return;
    const request = ++this.generation;
    const base = { period, versions, selected: index };
    this.present({ ...base, status: 'loading' });
    try {
      const result = await this.analytics.confrontations({ ...period, ...version });
      if (request === this.generation) this.present({ ...base, result, status: 'ready' });
    } catch (error) {
      if (request === this.generation) this.present({ ...base, status: 'error', error: message(error) });
    }
  }
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Bilan indisponible.';
}
