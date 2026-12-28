import type { ProxyOptions } from 'vite';

export function gameStatsProxy(target: string, token?: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    bypass(request) {
      const { headers, url, method } = request;
      // Do not forward credentials supplied by the browser through the general stats proxy.
      delete headers['x-whl-studio'];
      delete headers['x-whl-simulation-token'];
      delete headers['x-whl-replays'];
      delete headers['x-whl-participants-read'];
      if (!url?.startsWith('/api/game-stats/simulations')) return method === 'GET' ? undefined : false;
      const { host, origin } = headers;
      if (!host || !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) return false;
      if ((origin || method === 'POST') && origin !== `http://${host}`) return false;
      if (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin') return false;
      const path = url.slice('/api/game-stats/simulations'.length);
      if (method === 'GET' ? !/^\/[\w-]+$/.test(path)
        : method !== 'POST' || !/^(\/[\w-]+\/stop|\/?)$/.test(path)) return false;
      delete headers.origin;
      headers['x-whl-studio'] = '1';
      if (token) headers['x-whl-simulation-token'] = token;
    },
  };
}
