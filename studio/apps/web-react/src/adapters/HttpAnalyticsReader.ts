import type { AnalyticsPeriod, AnalyticsReader, AnalyticsScope, AnalyticsSelection, AnalyticsVersion } from '@game-data/application';
import type { ZodType } from 'zod';
import { analyticsPrefix, analyticsRoutes, successResponse } from './analyticsContract';

async function read<T>(route: keyof typeof analyticsRoutes, filters: unknown, schema: ZodType<T>): Promise<T> {
  const query = analyticsRoutes[route].query.safeParse(filters);
  if (!query.success) throw new Error('Vérifiez la période UTC (1 à 31 jours), les versions et la campagne éventuelle.');
  const response = await fetch(analyticsPrefix + route + '?' + new URLSearchParams(query.data), {
    cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'X-WHL-Analytics-Read': '1' },
  }).catch(() => { throw new Error('Le Studio ne répond pas.'); });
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
