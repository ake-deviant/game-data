import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import { gameStatsProxy } from '../../apps/web-react/vite/gameStatsProxy.ts';

describe('Proxy local des simulations', () => {
  const host = '127.0.0.1:5174';
  const proxy = gameStatsProxy('http://127.0.0.1:3001', 'test-token');
  const route = '/api/game-stats/simulations';
  const noop = { setHeader() {}, end() {} } as unknown as ServerResponse;
  function relay(method: string, url: string, extra: Record<string, string>) {
    const headers: Record<string, string> = { host, 'x-whl-studio': 'spoof', 'x-whl-simulation-token': 'invalid', ...extra };
    const result = proxy.bypass!({ method, url, headers } as IncomingMessage, noop, proxy);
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

  it('répond 503 JSON et bloque si SBA_SIMULATION_TOKEN est absent', () => {
    const proxyNoToken = gameStatsProxy('http://127.0.0.1:3001');
    let writtenStatus = 200;
    let writtenBody = '';
    const mockRes = {
      get statusCode() { return writtenStatus; },
      set statusCode(v: number) { writtenStatus = v; },
      setHeader() {},
      end(body: string) { writtenBody = body; },
    } as unknown as ServerResponse;
    const result = proxyNoToken.bypass!({ method: 'GET', url: route + '/options', headers: { host } } as IncomingMessage, mockRes, proxyNoToken);
    expect(result).toBe(false);
    expect(writtenStatus).toBe(503);
    const body = JSON.parse(writtenBody) as { success: boolean; error: { message: string } };
    expect(body.success).toBe(false);
    expect(body.error.message).toContain('SBA_SIMULATION_TOKEN');
  });

  it('bloque les routes hors préfixe simulation sans toucher Docker', () => {
    expect(relay('GET', '/api/game-stats', {}).result).toBe(false);
    expect(relay('GET', '/api/game-stats/bots/compare', {}).result).toBe(false);
    expect(relay('GET', '/api/game-stats/', {}).result).toBe(false);
  });
});

describe("configure : gestionnaire d'erreur proxy (ECONNREFUSED / panne Docker)", () => {
  const p = gameStatsProxy('http://127.0.0.1:3001', 'test-token');

  function mockResponse() {
    let statusCode = 200;
    let body = '';
    const res = {
      get statusCode() { return statusCode; },
      set statusCode(v: number) { statusCode = v; },
      writableEnded: false,
      setHeader() {},
      end(b: string) { body = b; },
    };
    return { res, getStatus: () => statusCode, getBody: () => body };
  }

  it('répond 503 JSON sur panne Docker (ECONNREFUSED)', () => {
    const emitter = new EventEmitter();
    p.configure!(emitter as never, p);
    const { res, getStatus, getBody } = mockResponse();
    emitter.emit('error', new Error('ECONNREFUSED'), {}, res);
    expect(getStatus()).toBe(503);
    const parsed = JSON.parse(getBody()) as { success: boolean; error: { message: string } };
    expect(parsed.success).toBe(false);
    expect(parsed.error.message.length).toBeGreaterThan(0);
  });

  it('ne réécrit pas une réponse déjà terminée', () => {
    const emitter = new EventEmitter();
    p.configure!(emitter as never, p);
    const { res, getStatus } = mockResponse();
    res.writableEnded = true;
    emitter.emit('error', new Error('ECONNREFUSED'), {}, res);
    expect(getStatus()).toBe(200);
  });

  it('ignore les sockets WebSocket (sans statusCode)', () => {
    const emitter = new EventEmitter();
    p.configure!(emitter as never, p);
    const socket = { writableEnded: false };
    expect(() => emitter.emit('error', new Error('ws'), {}, socket)).not.toThrow();
  });
});
