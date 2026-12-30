import type { AnalyticsPeriod, AnalyticsVersions, JourneyReport, ReadAnalytics, RecordedGame } from '@game-data/application';
import type { CampaignHistoryController } from './CampaignHistoryController.ts';

export type DuelAnalysis = Awaited<ReturnType<ReadAnalytics['confrontations']>>;
export type InsightAnalysis = Awaited<ReturnType<ReadAnalytics['insights']>>;
export type AnalyticsSection = 'confrontations' | 'pace' | 'balance' | 'bots' | 'quality';

interface Filters {
  period: AnalyticsPeriod;
  source: 'human' | 'simulation' | 'client';
  section: AnalyticsSection;
  campaignId: string;
  games?: readonly RecordedGame[];
}

interface AnalyticsViewModel extends Filters {
  status: 'idle' | 'loading' | 'ready' | 'error';
  versions?: AnalyticsVersions;
  selected?: number;
  result?: DuelAnalysis;
  insights?: InsightAnalysis;
  journeys?: JourneyReport;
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
  private model: AnalyticsViewModel = {
    period: lastSevenDays(Date.now()), status: 'idle', source: 'human', section: 'confrontations', campaignId: '',
  };
  private manualPeriod = this.model.period;
  public constructor(private readonly analytics: ReadAnalytics, public readonly history: CampaignHistoryController) {}

  public getViewModel = () => this.model;
  public subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private present(model: AnalyticsViewModel) {
    this.model = model;
    this.listeners.forEach(listener => listener());
  }

  private filters(): Filters {
    const { period, source, section, campaignId, games } = this.model;
    return { period, source, section, campaignId, games };
  }

  private reset(changes: Partial<Filters>) {
    ++this.generation;
    this.present({ ...this.filters(), ...changes, status: 'idle' });
  }

  public changePeriod(period: AnalyticsPeriod) {
    if (this.model.source !== 'simulation') this.manualPeriod = period;
    this.reset({ period });
  }

  public changeSource(source: Filters['source']) {
    if (source !== this.model.source) this.reset({ source, section: source === 'simulation' ? 'bots' : 'confrontations',
      period: this.manualPeriod, campaignId: '', games: undefined });
  }

  public changeCampaign(campaignId: string) {
    if (this.model.source === 'simulation') this.reset({ campaignId, games: undefined });
  }

  public async openCampaign(campaignId: string) {
    if (!campaignId) return;
    const request = ++this.generation;
    const base: Filters = { source: 'simulation', section: 'bots', campaignId, period: this.manualPeriod };
    this.present({ ...base, status: 'loading' });
    try {
      const games = await this.history.campaign(campaignId);
      if (request !== this.generation) return;
      const ends = games.flatMap(game => game.endedAt ? [Date.parse(game.endedAt)] : []);
      if (!ends.length || !ends.every(Number.isFinite)) {
        this.present({ ...base, games, status: 'ready' });
        return;
      }
      const day = 86400000;
      const start = Math.floor(Math.min(...ends) / day) * day;
      const end = (Math.floor(Math.max(...ends) / day) + 1) * day;
      if (end - start > 31 * day) {
        this.present({ ...base, games, status: 'error', error: 'Cette campagne dépasse les 31 jours autorisés pour les mesures de groupe.' });
        return;
      }
      const period = { fromInclusive: new Date(start).toISOString(), toExclusive: new Date(end).toISOString() };
      this.present({ ...base, games, period, status: 'loading' });
      const versions = await this.analytics.versions({ ...period, campaignId });
      if (request !== this.generation) return;
      this.present({ ...base, games, period, versions, status: 'ready' });
      if (versions.items.length) await this.select(0);
    } catch (error) {
      if (request === this.generation) this.present({ ...this.filters(), status: 'error',
        error: error instanceof Error ? error.message : 'Historique de la campagne indisponible.' });
    }
  }

  public async changeSection(section: AnalyticsSection) {
    const { source, selected, insights, status } = this.model;
    if (source === 'client' || status === 'loading' || section === this.model.section
      || (source === 'human' ? section === 'bots' : section === 'confrontations')) return;
    if (selected !== undefined && (!insights || section === 'confrontations')) {
      await this.loadSelection(selected, section);
    } else {
      this.present({ ...this.model, section });
    }
  }

  private async request(base: Filters & Pick<AnalyticsViewModel, 'versions' | 'selected'>,
    load: () => Promise<Pick<AnalyticsViewModel, 'versions' | 'result' | 'insights' | 'journeys'>>) {
    const request = ++this.generation;
    this.present({ ...base, status: 'loading' });
    try {
      const data = await load();
      if (request === this.generation) this.present({ ...base, ...data, status: 'ready' });
    } catch (error) {
      if (request === this.generation) this.present({ ...base, status: 'error',
        error: error instanceof Error ? error.message : 'Bilan indisponible.' });
    }
  }

  private scope() {
    const { source, period, campaignId } = this.model;
    return source === 'simulation' ? { ...period, campaignId } : period;
  }

  public async loadVersions() {
    if (this.model.source === 'client') return;
    const scope = this.scope();
    await this.request(this.filters(), async () => ({ versions: await this.analytics.versions(scope) }));
  }

  public async loadJourneys() {
    const { source, period } = this.model;
    if (source === 'client') await this.request(this.filters(), async () => ({ journeys: await this.analytics.journeys(period) }));
  }

  public select(index: number) {
    return this.loadSelection(index, this.model.section);
  }

  private async loadSelection(index: number, section: AnalyticsSection) {
    const { versions, games } = this.model;
    const version = versions?.items[index];
    if (!version) return;
    const selection = { ...this.scope(), ...version };
    await this.request({ ...this.filters(), section, versions, selected: index }, async () => section === 'confrontations'
      ? { result: await this.analytics.confrontations(selection) }
      : { insights: await this.analytics.insights(selection, versions.items.length === 1 ? games : undefined) });
  }
}
