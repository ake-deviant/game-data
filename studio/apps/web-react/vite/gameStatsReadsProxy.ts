import type { ProxyOptions } from 'vite';

const credentialHeaders = ['x-whl-studio', 'x-whl-simulation-token', 'x-whl-replays', 'x-whl-participants-read'];

export function gameStatsReadsProxy(target: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    bypass(request) {
      const { headers, method } = request;
      for (const h of credentialHeaders) delete headers[h];
      if (method !== 'GET') return false;
    },
  };
}
