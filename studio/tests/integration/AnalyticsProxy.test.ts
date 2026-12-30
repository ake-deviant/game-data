import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { relayAnalytics } from '../../apps/web-react/vite/analyticsProxy.ts';
import fixture from '../fixtures/analytics/duel.v1.exemple.json';

const query = 'fromInclusive=2026-12-01T00:00:00Z&toExclusive=2026-12-08T00:00:00Z';
const url = '/api/analytics/v1/versions?' + query;
const target = 'http://localhost:3000';
const headers = { host: '127.0.0.1:5174', 'sec-fetch-site': 'same-origin', 'x-whl-analytics-read': '1' };
const data = { items: [], historyOnlyGames: 2 };
async function relay(options: Record<string, unknown> = {}, server = target) {
  const request = { url, headers, method: 'GET', socket: { remoteAddress: '127.0.0.1' }, ...options };
  const response = { statusCode: 200, setHeader: vi.fn(), end: vi.fn() };
  await relayAnalytics(request as unknown as IncomingMessage, response as unknown as ServerResponse, server, 'configured-test-token');
  expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  return { status: response.statusCode, body: JSON.parse(response.end.mock.calls[0][0]) };
}
afterEach(() => vi.unstubAllGlobals());

describe('Proxy analytique de développement', () => {
  it('valide la provenance des tours hors campagne et les bornes du journal', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const url = '/api/analytics/v1/duels/' + fixture.data.gameId;
    const data = { ...fixture.data, campaignId: null };
    for (const source of ['engine', 'replay', 'archive', 'mixed', 'none']) {
      const body = { success: true, data: { ...data,
        turns: data.turns.map(t => ({ ...t, source, attackObserved: source !== 'none' })) } };
      fetch.mockResolvedValueOnce(Response.json(body));
      expect((await relay({ url })).body).toEqual(body);
    }
    for (const extra of [{ turnCount: 10_001 }, { turns: [{ ...data.turns[0], source: 'other' }] },
      { turns: [{ ...data.turns[0], attackObserved: 1 }] }]) {
      fetch.mockResolvedValueOnce(Response.json({ success: true, data: { ...data, ...extra } }));
      expect((await relay({ url })).status).toBe(502);
    }
  });

  it('transmet le maximum de matchs par action et refuse les valeurs invalides', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const url = '/api/analytics/v1/duels/' + fixture.data.gameId;
    for (const maxMatchesInCascade of [2, 0, null, '2', -1, 1.5]) {
      const body = structuredClone(fixture);
      Object.assign(body.data.turns[0].seats[0], { maxMatchesInCascade });
      fetch.mockResolvedValueOnce(Response.json(body));
      const result = await relay({ url });
      if (maxMatchesInCascade === null || maxMatchesInCascade === 0 || maxMatchesInCascade === 2) {
        expect(result.body).toEqual(body);
      } else expect(result.status).toBe(502);
    }
  });

  it('préserve le solde IP de fin de tour, même inconnu, et rejette un solde mal formé', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const url = '/api/analytics/v1/duels/' + fixture.data.gameId;
    for (const ipReached of [15, 0, null, '15', -1]) {
      const body = structuredClone(fixture);
      Object.assign(body.data.turns[1].seats[0], { ipReached });
      fetch.mockResolvedValueOnce(Response.json(body));
      const result = await relay({ url });
      if (ipReached === '15' || ipReached === -1) expect(result.status).toBe(502);
      else expect(result.body).toEqual(body);
    }
  });

  it('limite les duels au GET local sans paramètres et distingue un ancien serveur du journal absent', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const prefix = '/api/analytics/v1/duels/';
    const url = prefix + fixture.data.gameId;
    for (const id of ['', '.', '..', 'a?foo=bar', 'a?', 'a/b', 'a'.repeat(129)]) {
      expect((await relay({ url: prefix + id })).status).toBe(403);
    }
    expect((await relay({ url, method: 'POST' })).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockResolvedValueOnce(Response.json(fixture))
      .mockResolvedValueOnce(Response.json({ success: true, data: { ...fixture.data, private: true } }))
      .mockResolvedValueOnce(new Response('route absente', { status: 404, headers: { 'content-type': 'text/html' } }))
      .mockResolvedValueOnce(Response.json({ success: false, error: { code: 'DUEL_UNAVAILABLE' } }, { status: 404 }));
    expect((await relay({ url })).body).toEqual(fixture);
    expect(fetch.mock.calls[0][0]).toBe(target + url);
    expect((await relay({ url })).status).toBe(502);
    for (const code of ['DUEL_UNSUPPORTED', 'DUEL_UNAVAILABLE']) {
      expect(await relay({ url })).toMatchObject({ status: 404, body: { error: { code } } });
    }
  });

  it('reconstruit la requête sans transmettre les identifiants du navigateur ni suivre une redirection', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, data: { ...data, internal: 'private' } }));
    vi.stubGlobal('fetch', fetch);
    const result = await relay({ headers: { ...headers, origin: 'http://' + headers.host,
      'x-whl-analytics-token': 'invalid', 'x-whl-studio': 'spoof', authorization: 'private', cookie: 'private' } });
    expect(result).toEqual({ status: 200, body: { success: true, data } });
    const [path, options] = fetch.mock.calls[0];
    expect(path).toBe(target + '/api/analytics/v1/versions?' + new URLSearchParams(query));
    expect(options.headers).toEqual({ 'X-WHL-Studio': '1', 'X-WHL-Analytics-Token': 'configured-test-token' });
    expect(options.redirect).toBe('error');
  });

  it('rejette les accès distants, écritures et chemins inattendus avant tout envoi', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const change of [
      { method: 'POST' }, { headers: { ...headers, origin: 'http://localhost:9000' } },
      { headers: { ...headers, 'sec-fetch-site': 'cross-site' } }, { headers: { host: headers.host } },
      { headers: { ...headers, host: 'localhost.example' } }, { socket: { remoteAddress: '192.0.2.1' } },
      { url: '/api/analytics/v1/other?' + query }, { url: '/api/analytics/v1/../v1/versions?' + query },
    ]) expect((await relay(change)).status).toBe(403);
    for (const server of ['https://example.org', 'http://localhost@example.org', 'http://user@localhost', target + '/other']) {
      expect((await relay({}, server)).status).toBe(403);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuse les doublons, champs superflus et périodes hors limites, exige les deux versions ensemble', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const path of [
      url + '&' + query, url + '&marketingCampaignId=test', url.replace('12-08', '11-30'), url.replace('12-08', '12-32'),
      url + '&campaignId=', url + '&campaignId=test&campaignId=test', url + '&campaignId=../test',
      url.replace('versions', 'journeys') + '&campaignId=test',
      url.replace('versions', 'journeys') + '&rulesetVersion=r&catalogVersion=c',
      url.replace('versions', 'confrontations') + '&rulesetVersion=r&catalogVersion=c&campaignId=test',
      url.replace('versions', 'insights') + '&rulesetVersion=r',
      url.replace('versions', 'confrontations') + '&catalogVersion=test',
    ]) expect((await relay({ url: path })).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('limite les campagnes aux versions et mesures, filtre les réponses invalides avant le navigateur', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ success: true, data }));
    vi.stubGlobal('fetch', fetch);
    expect((await relay({ url: url + '&campaignId=demo-sim' })).status).toBe(200);
    expect(fetch.mock.calls[0][0]).toContain('&campaignId=demo-sim');
    for (const route of ['insights', 'journeys']) {
      const filters = route === 'insights' ? '&rulesetVersion=r&catalogVersion=c&campaignId=test' : '';
      fetch.mockResolvedValueOnce(Response.json({ success: true, data: { sessionId: 'private' } }));
      const response = await relay({ url: url.replace('versions', route) + filters });
      expect(response.status).toBe(502);
      expect(JSON.stringify(response.body)).not.toContain('private');
    }
  });

  it('distingue les erreurs de requête, d’accès et de stockage, sans transférer les détails internes', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const status of [400, 403, 503]) {
      fetch.mockResolvedValueOnce(Response.json({ error: 'private' }, { status }));
      const response = await relay();
      expect(response.status).toBe(status);
      expect(JSON.stringify(response.body)).not.toContain('private');
    }
    fetch.mockResolvedValueOnce(Response.json({ success: true, data: { invalid: true } }));
    expect((await relay()).status).toBe(502);
    fetch.mockRejectedValueOnce(new Error('private'));
    expect((await relay()).status).toBe(503);
  });
});
