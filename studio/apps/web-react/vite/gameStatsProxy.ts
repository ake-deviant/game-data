import type { ServerResponse } from 'node:http';
import type { ProxyOptions } from 'vite';

const simulationsPrefix = '/api/game-stats/simulations';

export function gameStatsProxy(target: string, token?: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    bypass(request, response: ServerResponse | undefined) {
      const { headers, url, method } = request;
      delete headers['x-whl-studio'];
      delete headers['x-whl-simulation-token'];
      delete headers['x-whl-replays'];
      delete headers['x-whl-participants-read'];
      if (!url?.startsWith(simulationsPrefix)) return false;
      if (!token) {
        if (response) {
          response.statusCode = 503;
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify({ success: false, error: { message: 'Simulation non configurée. Définissez SBA_SIMULATION_TOKEN avant de démarrer Vite.' } }));
        }
        return false;
      }
      const { host, origin } = headers;
      if (!host || !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) return false;
      if ((origin || method === 'POST') && origin !== `http://${host}`) return false;
      if (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin') return false;
      const path = url.slice(simulationsPrefix.length);
      if (method === 'GET' ? !/^\/[\w-]+$/.test(path)
        : method !== 'POST' || !/^(\/[\w-]+\/stop|\/?)$/.test(path)) return false;
      delete headers.origin;
      headers['x-whl-studio'] = '1';
      headers['x-whl-simulation-token'] = token;
    },
    configure(proxy) {
      proxy.on('error', (_err, _req, res) => {
        if (!('statusCode' in res)) return;
        const sr = res as ServerResponse;
        if (sr.writableEnded) return;
        sr.statusCode = 503;
        sr.setHeader('Content-Type', 'application/json');
        sr.end(JSON.stringify({ success: false, error: { message: 'Service de simulation indisponible.' } }));
      });
    },
  };
}
