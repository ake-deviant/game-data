import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { gameStatsProxy } from '../../apps/web-react/vite/gameStatsProxy.ts';

describe('Proxy local des simulations', () => {
  const host = '127.0.0.1:5174';
  const proxy = gameStatsProxy('http://localhost:3000', 'test-token');
  const route = '/api/game-stats/simulations';
  function relay(method: string, url: string, extra: Record<string, string>) {
    const headers: Record<string, string> = { host, 'x-whl-studio': 'spoof', 'x-whl-simulation-token': 'invalid', ...extra };
    const result = proxy.bypass!({ method, url, headers } as IncomingMessage, undefined, proxy);
    return { result, headers };
  }

  it('transmet uniquement les en-têtes ajoutés par Studio pour les quatre routes', () => {
    for (const path of ['', '/campaign-1/stop', '/options', '/campaign-1']) {
      const post = path === '' || path.endsWith('/stop');
      const { result, headers } = relay(post ? 'POST' : 'GET', route + path, post ? { origin: 'http://' + host } : {});
      expect(result).toBeUndefined();
      expect(headers).toEqual({ host, 'x-whl-studio': '1', 'x-whl-simulation-token': 'test-token' });
    }
    expect(relay('GET', '/api/game-stats', { 'x-whl-replays': '1', 'x-whl-participants-read': '1' }).headers).toEqual({ host });
  });

  it('bloque les écritures hors origine et les chemins inattendus', () => {
    expect(relay('POST', route, {}).result).toBe(false);
    expect(relay('POST', '/api/game-stats', { origin: 'http://' + host }).result).toBe(false);
    expect(relay('POST', route, { origin: 'http://' + host, 'sec-fetch-site': 'cross-site' }).result).toBe(false);
    expect(relay('POST', route, { host: 'autre.test', origin: 'http://autre.test' }).result).toBe(false);
    expect(relay('POST', route, { origin: 'http://localhost:5000' }).result).toBe(false);
    expect(relay('GET', route + '/options', { host: 'autre.test' }).result).toBe(false);
    expect(relay('GET', route + '/options', { 'sec-fetch-site': 'cross-site' }).result).toBe(false);
    expect(relay('POST', route + '/autre', { origin: 'http://' + host }).result).toBe(false);
  });
});
