import type { AnalyticsPeriod, AnalyticsReader, AnalyticsScope, AnalyticsSelection, AnalyticsVersion } from '@game-data/application';
import type { ZodType } from 'zod';
import { analyticsPrefix, analyticsRoutes, duel, gameId, successResponse } from './analyticsContract';

async function read<T>(route: keyof typeof analyticsRoutes, filters: unknown, schema: ZodType<T>): Promise<T> {
  const query = analyticsRoutes[route].query.safeParse(filters);
  if (!query.success) throw new Error('Vérifiez la période UTC (1 à 31 jours), les versions et la campagne éventuelle.');
  const response = await request(route + '?' + new URLSearchParams(query.data));
  return parse(response, schema);
}

async function request(path: string) {
  return fetch(analyticsPrefix + path, {
    cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'X-WHL-Analytics-Read': '1' },
  }).catch(() => { throw new Error('Le Studio ne répond pas.'); });
}

async function parse<T>(response: Response, schema: ZodType<T>): Promise<T> {
  if (response.status === 403) throw new Error('Accès refusé. Vérifiez la configuration analytique locale.');
  if (response.status === 400) throw new Error('Filtres refusés par le serveur.');
  if (response.status === 503) throw new Error('Analyse indisponible ou trop volumineuse. Réduisez la période ou vérifiez le stockage du serveur.');
  if (!response.ok) throw new Error('Analyse indisponible. Vérifiez le serveur local et son stockage.');
  const envelope = successResponse.safeParse(await response.json().catch(() => null));
  const result = envelope.success && schema.safeParse(envelope.data.data);
  if (!result || !result.success) throw new Error('Format du bilan analytique incompatible.');
  return result.data;
}

export class HttpAnalyticsReader implements AnalyticsReader {
  public async duel(id: string) {
    if (!gameId.safeParse(id).success) throw new Error('Référence de partie invalide.');
    const response = await request('duels/' + id);
    if (response.status === 404) {
      const body = await response.json().catch(() => null);
      if (body?.error?.code === 'DUEL_UNSUPPORTED') return 'unsupported' as const;
      if (body?.error?.code === 'DUEL_UNAVAILABLE') return 'unavailable' as const;
      throw new Error('Journal de partie introuvable.');
    }
    return parse(response, duel);
  }

  public versions(scope: AnalyticsScope) {
    return read('versions', scope, analyticsRoutes.versions.response);
  }
  public insights(selection: AnalyticsScope & AnalyticsVersion) {
    return read('insights', selection, analyticsRoutes.insights.response);
  }
  public journeys(period: AnalyticsPeriod) {
    return read('journeys', period, analyticsRoutes.journeys.response);
  }
  public confrontations(selection: AnalyticsSelection) {
    return read('confrontations', selection, analyticsRoutes.confrontations.response);
  }
}
