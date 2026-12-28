import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { analyticsPrefix, analyticsRoutes, successResponse } from '../src/adapters/analyticsContract.ts';

const localHost = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

/** Uniquement sur le serveur de développement. Aucun en-tête du navigateur n'est relayé. */
export function analyticsProxy(target: string, token?: string): Plugin {
  return {
    name: 'studio-analytics',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith('/api/analytics')) return next();
        void relayAnalytics(request, response, target, token);
      });
    },
  };
}

export async function relayAnalytics(req: IncomingMessage, res: ServerResponse, target: string, token?: string) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  const reject = (status: number) => {
    res.statusCode = status;
    res.end(JSON.stringify({ success: false, error: { code: 'ANALYTICS_UNAVAILABLE', message: 'Bilan indisponible.' } }));
  };
  const { host, origin } = req.headers;
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '');
  if (!local || !host || !localHost.test(host) || req.method !== 'GET'
    || req.headers['x-whl-analytics-read'] !== '1' || (origin && origin !== 'http://' + host)
    || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return reject(403);

  const url = req.url ?? '';
  const path = url.split('?')[0];
  if (path !== analyticsPrefix + 'versions' && path !== analyticsPrefix + 'confrontations') return reject(403);
  const route = path === analyticsPrefix + 'versions' ? analyticsRoutes.versions : analyticsRoutes.confrontations;
  const params = new URLSearchParams(url.slice(path.length + 1));
  const query = route.query.safeParse(Object.fromEntries(params));
  if (!query.success || params.size !== Object.keys(query.data).length) return reject(400);

  try {
    const server = new URL(target);
    if (!localHost.test(server.host) || !['http:', 'https:'].includes(server.protocol)
      || server.username || server.password || server.pathname !== '/' || server.search || server.hash) return reject(403);
    const response = await fetch(server.origin + path + '?' + new URLSearchParams(query.data), {
      headers: { 'X-WHL-Studio': '1', ...(token && { 'X-WHL-Analytics-Token': token }) },
      redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return reject([400, 403, 503].includes(response.status) ? response.status : 502);
    const envelope = successResponse.safeParse(await response.json());
    const result = envelope.success && route.response.safeParse(envelope.data.data);
    if (!result || !result.success) return reject(502);
    res.end(JSON.stringify({ success: true, data: result.data }));
  } catch {
    reject(503);
  }
}
