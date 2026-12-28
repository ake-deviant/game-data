import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { gameStatsReadsProxy } from '../../apps/web-react/vite/gameStatsReadsProxy.ts';
import { gameStatsProxy } from '../../apps/web-react/vite/gameStatsProxy.ts';

describe('Proxy de lectures /api/game-stats', () => {
  const host = '127.0.0.1:5174';
  const readsTarget = 'http://localhost:3000';
  const proxy = gameStatsReadsProxy(readsTarget);
  const route = '/api/game-stats';

  function relay(method: string, url: string, extra: Record<string, string> = {}) {
    const headers: Record<string, string> = {
      host,
      'x-whl-studio': 'spoof',
      'x-whl-simulation-token': 'injected',
      'x-whl-replays': 'injected',
      'x-whl-participants-read': 'injected',
      ...extra,
    };
    const result = proxy.bypass!({ method, url, headers } as IncomingMessage, undefined as never, proxy);
    return { result, headers };
  }

  it('transmet les GET et supprime tous les en-têtes de credentials', () => {
    const { result, headers } = relay('GET', route + '?page=1');
    expect(result).toBeUndefined();
    expect(headers).toEqual({ host });
  });

  it('bloque les méthodes non-GET (POST, PUT, DELETE)', () => {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      expect(relay(method, route).result).toBe(false);
    }
  });

  it('ne propage jamais le jeton de simulation', () => {
    const { headers } = relay('GET', route + '/game-1');
    expect(headers).not.toHaveProperty('x-whl-simulation-token');
    expect(headers).not.toHaveProperty('x-whl-studio');
  });

  it('supprime les credentials même sur un GET refusé (robustesse)', () => {
    const { headers } = relay('POST', route, { 'x-whl-simulation-token': 'secret' });
    expect(headers).not.toHaveProperty('x-whl-simulation-token');
  });
});

describe('Séparation simulation / lectures', () => {
  const host = '127.0.0.1:5174';
  const simulationRoute = '/api/game-stats/simulations';
  const readsProxy = gameStatsReadsProxy('http://localhost:3000');
  const simProxy = gameStatsProxy('http://127.0.0.1:3001', 'secret-token');

  it('le proxy de lectures laisse passer un GET simulation (non routé en prod, mais sans erreur)', () => {
    const headers: Record<string, string> = { host };
    const result = readsProxy.bypass!({ method: 'GET', url: simulationRoute + '/options', headers } as IncomingMessage, undefined as never, readsProxy);
    expect(result).toBeUndefined();
    expect(headers).not.toHaveProperty('x-whl-simulation-token');
  });

  it('le proxy simulation bloque toute route hors préfixe simulation (pas de repli vers Node)', () => {
    const noop = { setHeader() {}, end() {} } as never;
    for (const url of ['/api/game-stats', '/api/game-stats?page=1', '/api/game-stats/bots/compare', '/api/analytics/v1/versions']) {
      const headers: Record<string, string> = { host };
      const result = simProxy.bypass!({ method: 'GET', url, headers } as IncomingMessage, noop, simProxy);
      expect(result).toBe(false);
      expect(headers).not.toHaveProperty('x-whl-simulation-token');
    }
  });

  it('le proxy simulation ajoute le jeton uniquement sur ses routes propres', () => {
    const noop = { setHeader() {}, end() {} } as never;
    for (const path of ['/options', '/campaign-1']) {
      const headers: Record<string, string> = { host };
      simProxy.bypass!({ method: 'GET', url: simulationRoute + path, headers } as IncomingMessage, noop, simProxy);
      expect(headers['x-whl-simulation-token']).toBe('secret-token');
      expect(headers['x-whl-studio']).toBe('1');
    }
    const readHeaders: Record<string, string> = { host };
    readsProxy.bypass!({ method: 'GET', url: '/api/game-stats?page=1', headers: readHeaders } as IncomingMessage, undefined as never, readsProxy);
    expect(readHeaders).not.toHaveProperty('x-whl-simulation-token');
    expect(readHeaders).not.toHaveProperty('x-whl-studio');
  });

  it('suivi et arrêt restent routés vers Docker indépendamment du Node local', () => {
    const noop = { setHeader() {}, end() {} } as never;
    for (const [method, path] of [['GET', '/campaign-1'], ['POST', '/campaign-1/stop']] as const) {
      const headers: Record<string, string> = { host, ...(method === 'POST' ? { origin: 'http://' + host } : {}) };
      const result = simProxy.bypass!({ method, url: simulationRoute + path, headers } as IncomingMessage, noop, simProxy);
      expect(result).toBeUndefined();
      expect(headers['x-whl-simulation-token']).toBe('secret-token');
    }
  });
});
