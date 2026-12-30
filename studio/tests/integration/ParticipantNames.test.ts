import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RecordedGame } from '@game-data/application';
import { gameStatsComposition } from '../../apps/web-react/src/composition/gameStatsComposition';
import { relayParticipants } from '../../apps/web-react/vite/participantsProxy';

const route = '/api/studio-participants';
const url = route + '?gameId=demo&gameId=other';
const host = '127.0.0.1:5174';
const headers = { host, 'sec-fetch-site': 'same-origin', 'x-whl-participants-read': '1' };
const row = { gameId: 'demo', playerId: 'p1', pseudo: 'Rose' };
const success = { success: true, data: { items: [row] } };
const bot = { playerId: 'p2', botId: 'heuristic-v4', commanderId: 'Safari', commanderName: 'Safari',
  healthPoints: 12, rawHealthPoints: 12, controller: 'bot' as const };
const human = { ...bot, controller: 'human' as const, playerId: 'p1', botId: null };
const game: RecordedGame = { gameId: row.gameId, mode: 'human-vs-bot', players: [human, bot], turnCount: 1,
  status: 'interrupted', startedAt: '', updatedAt: '', endedAt: null, reason: 'removed', result: null, durationMinutes: null };

function fakeServer(body: unknown = success, statusCode = 200) {
  const request = new EventEmitter();
  return vi.spyOn(http, 'request').mockImplementation(((_options: http.RequestOptions, receive: (r: IncomingMessage) => void) =>
    Object.assign(request, {
      end() {
        const reply = Readable.from([Buffer.from(JSON.stringify(body))]);
        receive(Object.assign(reply, { statusCode, headers: { 'content-type': 'application/json' } }) as IncomingMessage);
      },
    })) as typeof http.request);
}

async function relay(change: Record<string, unknown> = {}, target = 'http://localhost:3000') {
  const req = { url, headers, method: 'GET', socket: { remoteAddress: '127.0.0.1' }, ...change };
  const res = { statusCode: 200, setHeader: vi.fn(), end: vi.fn() };
  await relayParticipants(req as unknown as IncomingMessage, res as unknown as ServerResponse, target);
  expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  return { status: res.statusCode, body: JSON.parse(res.end.mock.calls[0][0]) };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Proxy privé des pseudos', () => {
  it('ne transmet que les références de partie et le marqueur privé sur la boucle locale', async () => {
    const request = fakeServer();
    expect(await relay({ headers: { ...headers, origin: 'http://' + host, authorization: 'inconnu', cookie: 'secret' },
      url: url + '&gameId=demo' })).toEqual({ status: 200, body: success });
    expect(request).toHaveBeenCalledOnce();
    const options = request.mock.calls[0][0] as http.RequestOptions;
    expect(options).toMatchObject({ hostname: '127.0.0.1', port: '3000', method: 'GET', agent: false,
      path: '/api/replays/participants?replayVersion=1&gameId=demo&gameId=other' });
    expect(options.headers).toEqual({ Host: 'localhost:3000', 'X-WHL-Replays': '1' });
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('refuse les autres origines, relais, méthodes, destinations et paramètres', async () => {
    const request = fakeServer();
    for (const change of [{ method: 'POST' }, { socket: { remoteAddress: '192.0.2.1' } }, { headers: { host } },
      { headers: { ...headers, origin: 'http://localhost:9000' } }, { headers: { ...headers, host: 'localhost.example' } },
      { headers: { ...headers, 'sec-fetch-site': 'cross-site' } }, { headers: { ...headers, 'x-forwarded-for': '127.0.0.1' } },
      { headers: { ...headers, referer: 'https://example.org/' } }, { url: route + '/other?gameId=demo' },
    ]) expect((await relay(change)).status).toBe(403);
    for (const target of ['http://example.org', 'http://localhost@example.org', 'http://user@localhost', 'http://localhost/a']) {
      expect((await relay({}, target)).status).toBe(403);
    }
    for (const query of ['gameId=', 'gameId=../test', 'gameId=' + 'x'.repeat(129), 'gameId=demo&pseudo=x',
      'gameId=demo&replayVersion=2', new Array(101).fill('gameId=x').join('&')]) {
      expect((await relay({ url: route + '?' + query })).status).toBe(400);
    }
    expect(request).not.toHaveBeenCalled();
  });

  it('ne relaie ni les erreurs ni les données hors périmètre', async () => {
    for (const status of [301, 404, 503]) {
      fakeServer({ message: 'secret' }, status);
      expect(await relay()).toEqual({ status: 503, body: { success: false } });
    }
    for (const item of [{ ...row, gameId: 'unexpected' }, { ...row, session: 'secret' }, { ...row, pseudo: 'x'.repeat(65) }]) {
      fakeServer({ success: true, data: { items: [item] } });
      expect(await relay()).toEqual({ status: 502, body: { success: false } });
    }
  });
});

describe('Noms humains réservés à la page visible', () => {
  it('regroupe les humains, exclut les bots et rattache le pseudo uniquement à la bonne partie', async () => {
    const other = { ...game, gameId: 'other' };
    const bots: RecordedGame = { ...game, gameId: 'bots', mode: 'bot-vs-bot', players: [bot, { ...bot, playerId: 'p3' }] };
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ success: true, data: { items: [
      row, { ...row, playerId: 'p2', pseudo: 'Ignoré' }, { ...row, gameId: 'other', pseudo: 'Lune' },
    ] } }));
    vi.stubGlobal('fetch', fetch);
    const { participantNames } = gameStatsComposition();
    const { signal } = new AbortController();
    const active: RecordedGame = { ...game, status: 'in-progress', gameId: 'live', reason: null };
    expect((await participantNames.execute([bots, active], signal)).size).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
    const names = await participantNames.execute([game, other, bots, active], signal);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toBe(url);
    expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: 'omit', cache: 'no-store', mode: 'same-origin', redirect: 'error' });
    expect(fetch.mock.calls[0][1]?.headers).toEqual({ 'X-WHL-Participants-Read': '1' });
    expect(names.get(game)).toEqual(new Map([['p1', 'Rose']]));
    expect(names.get(other)).toEqual(new Map([['p1', 'Lune']]));
    expect(names.has({ ...game })).toBe(false);
    expect(names.has(bots)).toBe(false);
    expect(names.has(active)).toBe(false);
    expect(human).not.toHaveProperty('pseudo');
  });

  it('oublie les résultats tardifs, conflictuels et manquants sans rompre la liste', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json(success))
      .mockResolvedValueOnce(Response.json({ success: true, data: { items: [row, { ...row, pseudo: 'Lune' }] } }))
      .mockResolvedValueOnce(new Response('', { status: 404 })).mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'))
      .mockResolvedValueOnce(Response.json({ success: false })).mockResolvedValueOnce(Response.json({ success: true, data: { items: [] } }));
    vi.stubGlobal('fetch', fetch);
    const { participantNames } = gameStatsComposition();
    const controller = new AbortController();
    const pending = participantNames.execute([game], controller.signal);
    controller.abort();
    expect((await pending).size).toBe(0);
    for (let i = 0; i < 5; i++) expect((await participantNames.execute([game], new AbortController().signal)).size).toBe(0);
    expect(fetch).toHaveBeenCalledTimes(6);
  });
});
