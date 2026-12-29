import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { gameStatsComposition } from '../../apps/web-react/src/composition/gameStatsComposition';
import { AnalyticsView } from '../../apps/web-react/src/ui/AnalyticsView';
import { GameReport } from '../../apps/web-react/src/ui/GameReport';
import simulation from '../fixtures/analytics/insights.bots.v1.exemple.json';

const player = { commanderId: 'Safari', commanderName: 'Safari', controller: 'bot', healthPoints: 0, rawHealthPoints: 0 };
const game = {
  gameId: 'bot-1', campaignId: 'demo-sim', mode: 'bot-vs-bot', status: 'finished', reason: 'combat',
  startedAt: '2026-12-01T23:59:30Z', endedAt: '2026-12-02T00:00:33Z', updatedAt: '2026-12-02T00:00:33Z',
  durationMinutes: 1.05, turnCount: 19, result: { outcome: 'win', winnerId: 'A', loserId: 'B' },
  players: [{ ...player, playerId: 'B', botId: 'heuristic-v4' }, { ...player, playerId: 'A', botId: 'heuristic-v5', healthPoints: 87 }],
};
const reply = (data: unknown) => Response.json({ success: true, data });
const page = (items: unknown[], number = 1, totalPages = 1, total = items.length) => reply({ items, page: number, total, pageSize: 100, totalPages });
function setup() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return { ...gameStatsComposition(), fetch };
}
afterEach(() => vi.unstubAllGlobals());

describe('Recuperer toutes les parties d\'une campagne', () => {
  it('recupere 1 partie sur 1 page', async () => {
    const { fetch, historyController } = setup();
    fetch.mockResolvedValueOnce(page([game], 1, 1, 1));
    const result = await historyController.campaign('demo-sim');
    expect(result).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    const params = new URLSearchParams(String(fetch.mock.calls[0][0]).split('?')[1]);
    expect(params.get('campaignId')).toBe('demo-sim');
    expect(params.get('pageSize')).toBe('100');
  });

  it('recupere 101 parties sur 2 pages', async () => {
    const { fetch, historyController } = setup();
    const p1 = Array.from({ length: 100 }, (_, i) => ({ ...game, gameId: `g-${i + 1}` }));
    const p2 = [{ ...game, gameId: 'g-101' }];
    fetch.mockResolvedValueOnce(page(p1, 1, 2, 101)).mockResolvedValueOnce(page(p2, 2, 2, 101));
    const result = await historyController.campaign('demo-sim');
    expect(result).toHaveLength(101);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(new URLSearchParams(String(fetch.mock.calls[1][0]).split('?')[1]).get('page')).toBe('2');
  });

  it('recupere 300 parties sur 3 pages de 100', async () => {
    const { fetch, historyController } = setup();
    const makeGames = (from: number) => Array.from({ length: 100 }, (_, i) => ({ ...game, gameId: `g-${from + i}` }));
    fetch
      .mockResolvedValueOnce(page(makeGames(1), 1, 3, 300))
      .mockResolvedValueOnce(page(makeGames(101), 2, 3, 300))
      .mockResolvedValueOnce(page(makeGames(201), 3, 3, 300));
    const result = await historyController.campaign('demo-sim');
    expect(result).toHaveLength(300);
    expect(fetch).toHaveBeenCalledTimes(3);
    for (const [url] of fetch.mock.calls) {
      expect(String(url)).toContain('campaignId=demo-sim');
      expect(String(url)).toContain('pageSize=100');
    }
    expect(new URLSearchParams(String(fetch.mock.calls[2][0]).split('?')[1]).get('page')).toBe('3');
  });

  it('interrompt la lecture si la 300ᵉ partie arrive entre les deux premières pages', async () => {
    const { fetch, historyController } = setup();
    const games = Array.from({ length: 300 }, (_, i) => ({ ...game, gameId: `g-${300 - i}` }));
    fetch
      .mockResolvedValueOnce(page(games.slice(1, 101), 1, 3, 299))
      .mockResolvedValueOnce(page(games.slice(100, 200), 2, 3, 300))
      .mockResolvedValueOnce(page(games.slice(200), 3, 3, 300));
    await expect(historyController.campaign('demo-sim')).rejects.toThrow('Historique incomplet');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('refuse un identifiant de partie répété entre deux pages à total constant', async () => {
    const { fetch, historyController } = setup();
    const games = Array.from({ length: 100 }, (_, i) => ({ ...game, gameId: `g-${i + 1}` }));
    fetch.mockResolvedValueOnce(page(games, 1, 2, 101)).mockResolvedValueOnce(page([games[99]], 2, 2, 101));
    await expect(historyController.campaign('demo-sim')).rejects.toThrow('Historique incomplet');
  });

  it.each([1, 3])('refuse deux parties distinctes pour un total annoncé de %i', async total => {
    const { fetch, historyController } = setup();
    fetch.mockResolvedValueOnce(page([game, { ...game, gameId: 'bot-2' }], 1, 1, total));
    await expect(historyController.campaign('demo-sim')).rejects.toThrow('Historique incomplet');
  });

  it('rejette si un item n\'appartient pas a la campagne demandee', async () => {
    const { fetch, historyController } = setup();
    fetch.mockResolvedValueOnce(page([{ ...game, campaignId: 'autre' }], 1, 1, 1));
    await expect(historyController.campaign('demo-sim')).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('remonte l\'erreur si le serveur echoue sur une page intermediaire', async () => {
    const { fetch, historyController } = setup();
    const p1 = Array.from({ length: 100 }, (_, i) => ({ ...game, gameId: `g-${i + 1}` }));
    fetch
      .mockResolvedValueOnce(page(p1, 1, 2, 101))
      .mockResolvedValueOnce(Response.json({ success: false, error: { code: 'SERVER_ERROR', message: 'Erreur serveur' } }, { status: 500 }));
    await expect(historyController.campaign('demo-sim')).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('Retrouver un duel de bots', () => {
  const grids = ['grid-02954b18703e77fbd5918ed9', 'grid-0437fbdb1387f3248a6cab8f', 'grid-0448146b2e405d0ebe2b1f73'];
  const games = ['A', 'B', 'A', 'B', 'A', 'A'].map((winnerId, i) => ({
    ...game, gameId: 'duel-' + i, players: i % 2 ? [...game.players].reverse() : game.players,
    result: { outcome: 'win', winnerId, loserId: winnerId === 'A' ? 'B' : 'A' },
  }));
  const version = { rulesetVersion: simulation.rulesetVersion, catalogVersion: simulation.catalogVersion };
  const report = {
    ...simulation, completedGames: 6, bots: { pairedGames: 0, unpairedGames: 6, items: [] },
    period: { fromInclusive: '2026-12-02T00:00:00.000Z', toExclusive: '2026-12-03T00:00:00.000Z' },
    balance: { ...simulation.balance, matchups: grids.map((grid, i) => ({
      ...simulation.balance.matchups[0], grid, commanderA: 'Safari', commanderB: 'Safari', completedGames: 2,
      winsA: i === 2 ? 1 : 0, winsB: i === 2 ? 1 : 2,
    })) },
  };
  async function mirror(items: typeof games, versions = [version]) {
    const { fetch, analyticsController: controller } = setup();
    fetch.mockResolvedValueOnce(page(items)).mockResolvedValueOnce(reply({ items: versions, historyOnlyGames: 0 }))
      .mockResolvedValueOnce(reply(report));
    await controller.openCampaign('demo-sim');
    expect(fetch).toHaveBeenCalledTimes(3);
    const render = () => renderToStaticMarkup(createElement(AnalyticsView, { controller, onGame: vi.fn(), onGames: vi.fn() }));
    return { controller, render, fetch };
  }

  it('réunit les six duels Safari en une ligne et attribue les victoires aux bots par leur identifiant de campagne', async () => {
    const { render, controller } = await mirror(games);
    const bots = render();
    expect(bots).toContain('6 duels · 6 combats au total');
    expect(bots).toContain('Résultats des duels individuels');
    await controller.changeSection('balance');
    for (const html of [bots, render()]) {
      expect(html).not.toMatch(/grid-|grille|— et —|si[èe]ge|seat/i);
      expect(html.match(/<td>Safari · IA v5<\/td>/g)).toHaveLength(1);
      expect(html).toContain('<td>Safari · IA v5</td><td>Safari · IA v4</td><td>6</td><td>4</td><td>2</td><td>0</td>');
      expect(html).toContain('Décisions · 6');
      expect(html).toContain('Nuls inclus');
      expect(html.match(/A · 66,7 %<br\/>B · 33,3 %/g)).toHaveLength(2);
      for (const heading of ['Commandant A', 'Commandant B', 'Victoires A', 'Victoires B', 'Taux hors nuls', 'Détails']) {
        expect(html).toContain(heading);
      }
    }
  });

  it('ne fusionne pas deux duels de bots distincts qui jouent le même commandant', async () => {
    const changed = games.map((g, i) => i < 2 ? { ...g, players: g.players.map(p =>
      p.playerId === 'A' ? { ...p, botId: 'heuristic-v6' } : p) } : g);
    const { render } = await mirror(changed);
    expect(render()).toContain('<td>Safari · IA v6</td><td>Safari · IA v4</td><td>2</td><td>1</td><td>1</td>');
    expect(render()).toContain('<td>Safari · IA v5</td><td>Safari · IA v4</td><td>4</td><td>3</td><td>1</td>');
  });

  it('conserve les totaux sans attribuer les victoires si les combats ne correspondent pas au bilan', async () => {
    for (const { render } of [
      await mirror(games.slice(1)),
      await mirror(games, [version, { ...version, catalogVersion: 'other' }]),
      await mirror([{ ...games[0], result: { ...games[0].result, winnerId: 'inconnu' } }, ...games.slice(1)]),
    ]) {
      const html = render();
      expect(html).toContain('<td>Safari</td><td>Safari</td><td>6</td><td>Indisponible</td><td>Indisponible</td><td>0</td>');
      expect(html).toContain('Décisions · 6');
      expect(html).not.toMatch(/grid-|%/);
    }
  });

  it('ne reprend pas les vainqueurs de la campagne précédente quand le filtre change', async () => {
    const { controller, render, fetch } = await mirror(games);
    expect(render()).toContain('Safari · IA v5');
    controller.changeCampaign('other');
    fetch.mockResolvedValueOnce(reply({ items: [version], historyOnlyGames: 0 }))
      .mockResolvedValueOnce(reply({ ...report, campaignId: 'other' }));
    await controller.loadVersions();
    await controller.select(0);
    expect(render()).toContain('<td>Safari</td><td>Safari</td><td>6</td><td>Indisponible</td>');
    expect(render()).not.toContain('Safari · IA v5');
  });

  it('retrouve la dernière partie sans options de simulation et dédoublonne les campagnes entre pages', async () => {
    const { fetch, historyController, statsController, statsPresenter } = setup();
    fetch.mockResolvedValueOnce(page([game, { ...game, campaignId: undefined }], 1, 2))
      .mockResolvedValueOnce(page([game, { ...game, campaignId: 'old' }], 2, 2)).mockResolvedValueOnce(reply(game))
      .mockResolvedValueOnce(Response.json({ success: false, error: { code: 'DUEL_UNAVAILABLE' } }, { status: 404 }));
    await historyController.load();
    await historyController.load(historyController.getViewModel().nextPage);
    const { latest, campaigns } = historyController.getViewModel();
    expect(campaigns.map(g => g.campaignId)).toEqual(['demo-sim', 'old']);
    await statsController.select(latest!.gameId);
    const markup = renderToStaticMarkup(createElement(GameReport, { game: statsPresenter.getViewModel().selectedGame!, onCampaign: vi.fn() }));
    for (const text of ['Victoire de heuristic-v5', 'heuristic-v4', 'Safari', '19 tour', '1 min 03 s', '87']) expect(markup).toContain(text);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/game-stats?mode=bot-vs-bot&page=1&pageSize=100', '/api/game-stats?mode=bot-vs-bot&page=2&pageSize=100', '/api/game-stats/bot-1',
      '/api/analytics/v1/duels/bot-1',
    ]);
    expect(fetch.mock.calls.every(([, options]) => (options?.method ?? 'GET') === 'GET')).toBe(true);
  });

  it('sépare le duel unique des aller-retours et choisit la date de fin et la version sans saisie', async () => {
    const { fetch, analyticsController: controller } = setup();
    const { rulesetVersion, catalogVersion } = simulation;
    const period = { fromInclusive: '2026-12-02T00:00:00.000Z', toExclusive: '2026-12-03T00:00:00.000Z' };
    fetch.mockResolvedValueOnce(page([game])).mockResolvedValueOnce(reply({ items: [{ rulesetVersion, catalogVersion }], historyOnlyGames: 0 }))
      .mockResolvedValueOnce(reply({ ...simulation, period, completedGames: 1, bots: { pairedGames: 0, unpairedGames: 1, items: [] },
        quality: { ...simulation.quality, withEngineFacts: 1, withManifest: 1 },
        balance: { ...simulation.balance, matchups: [{ ...simulation.balance.matchups[0], winsB: 0, completedGames: 1 }] } }));
    await controller.openCampaign('demo-sim');
    expect(controller.getViewModel()).toMatchObject({ status: 'ready', period, selected: 0 });
    const markup = renderToStaticMarkup(createElement(AnalyticsView, { controller, onGame: vi.fn(), onGames: vi.fn() }));
    expect(markup).toContain('Résultats des duels individuels');
    expect(markup).not.toContain('Aucun aller-retour');
    expect(markup).toContain('Voir le duel');
    expect(markup).not.toContain('<input');
    for (const [url, options] of fetch.mock.calls) {
      expect(String(url)).toContain('campaignId=demo-sim');
      expect(options?.method ?? 'GET').toBe('GET');
    }
  });

  it('ignore les réponses tardives et conserve le résultat si les mesures sont absentes', async () => {
    const { fetch, analyticsController: controller } = setup();
    fetch.mockResolvedValueOnce(page([game])).mockResolvedValueOnce(page([game])).mockResolvedValueOnce(reply({ items: [], historyOnlyGames: 0 }));
    const stale = controller.openCampaign('demo-sim');
    controller.changeSource('human');
    await stale;
    expect(controller.getViewModel().games).toBeUndefined();
    await controller.openCampaign('demo-sim');
    expect(controller.getViewModel()).toMatchObject({ status: 'ready', games: [game], versions: { items: [] } });
  });
});
