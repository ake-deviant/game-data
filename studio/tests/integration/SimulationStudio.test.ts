import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Campaign, SimulationOptions } from '@game-data/application';
import { campaignMatchup, matchupProblem } from '@game-data/presentation';
import { gameStatsComposition } from '../../apps/web-react/src/composition/gameStatsComposition';
import { readingLabel } from '../../apps/web-react/src/ui/gamePlayerLabel';
import { BotComparisonView } from '../../apps/web-react/src/ui/BotComparisonView';
import { SimulationView } from '../../apps/web-react/src/ui/SimulationView';

const config = {
  players: [{ botId: 'heuristic-v4', commanderId: 'Safari' }, { botId: 'heuristic-v5', commanderId: 'Safari' }],
  games: 2, initialGridMode: 'shared', budgetMs: 2000,
} as const;
const running: Campaign = {
  campaignId: 'campaign-1', status: 'running', config, completed: 0, winsA: 0, winsB: 0, interrupted: 0,
  draws: 0, lastGameId: null, error: null,
};
const options: SimulationOptions = {
  commanders: [{ id: '12', name: 'Aegis' }, { id: 'Safari', name: 'Safari' }],
  bots: [{ id: 'heuristic-v4' }, { id: 'heuristic-v5' }],
  current: null,
};
const reply = (data: unknown) => Response.json({ success: true, data });

function studio() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return { ...gameStatsComposition(), fetch };
}

afterEach(() => vi.unstubAllGlobals());

describe('Campagnes du Studio, réponses HTTP simulées', () => {
  it('conserve les totaux des bots identiques et ne les classe que par identité de campagne', async () => {
    const app = studio();
    const { comparisonController, fetch } = app;
    const player = config.players[0];
    const matchup = campaignMatchup({ ...running, config: { ...config, players: [player, player] } });
    const winner = { ...player, wins: 1, losses: 0, winRatePercent: 100, decisiveWinRatePercent: 100 };
    const comparison = { mode: 'bot-vs-bot', totalGames: 1, finishedGames: 1, decidedGames: 1, draws: 0,
      inProgressGames: 0, interruptedGames: 0, bots: [winner, { ...winner, wins: 0, losses: 1, winRatePercent: 0, decisiveWinRatePercent: 0 }] };
    const participant = { ...player, controller: 'bot', commanderName: 'SEAT 1', healthPoints: 5, rawHealthPoints: 5 };
    const game = { gameId: 'duel', campaignId: running.campaignId, mode: 'bot-vs-bot', status: 'finished', reason: 'combat',
      startedAt: '', updatedAt: '', endedAt: '', durationMinutes: 1, turnCount: 2,
      result: { outcome: 'win', winnerId: 'A', loserId: 'B' },
      players: [{ ...participant, playerId: 'B' }, { ...participant, playerId: 'A' }] };
    const page = { items: [game], total: 1, page: 1, pageSize: 50, totalPages: 1 };
    fetch.mockImplementation(async url => reply(String(url).includes('/bots/compare') ? comparison : page));
    const render = () => renderToStaticMarkup(createElement(BotComparisonView, { ...app, onGame: vi.fn() }));
    await comparisonController.compare({ ...matchup, campaignId: undefined });
    const all = render();
    expect(all).toContain('Total · 1');
    expect(all).not.toMatch(/Victoires|Hors nuls|Comment lire les taux/);
    await comparisonController.compare(matchup);
    const campaign = render();
    expect(campaign).toContain('Victoires');
    expect(campaign).toContain('100 %');
    for (const html of [all, campaign]) {
      expect(html).toContain('Adversaires');
      expect(html).toContain('A · IA v4 gagne');
      expect(html).toContain('B · IA v4 · Safari');
      expect(html).not.toMatch(/si[èe]ge|seat|inversion|\bJ[12]\b/i);
    }
  });

  it('ne reprend pas les anciens libellés dans les erreurs de simulation', async () => {
    const app = studio();
    const current = { ...running, status: 'failed', error: 'SIEGES indisponibles' };
    app.fetch.mockResolvedValueOnce(reply({ ...options, current }));
    await app.simulationController.load();
    const render = () => renderToStaticMarkup(createElement(SimulationView, {
      ...app, onCampaign: vi.fn(), onCompare: vi.fn(), onGames: vi.fn(),
    }));
    expect(render()).toContain('Erreur de simulation.');
    app.fetch.mockResolvedValueOnce(Response.json({ success: false, error: { message: 'Seats' } }, { status: 400 }));
    await app.simulationController.load();
    expect(render()).not.toMatch(/si[èe]ge|seat/i);
  });

  it('charge les références serveur sans lancement, accepte les configurations identiques et évite les doubles envois', async () => {
    const { simulationController: controller, simulationPresenter: presenter, fetch } = studio();
    fetch.mockResolvedValueOnce(reply(options));
    await controller.load();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe('/api/game-stats/simulations/options');
    expect(presenter.getViewModel().config).toEqual(config);
    const a = { botId: 'heuristic-v4', commanderId: '12' };
    const input = { ...config, players: [a, a], initialGridMode: 'independent', games: 1 } as const;
    presenter.edit(input);
    fetch.mockResolvedValueOnce(reply({ ...running, config: input }));
    await Promise.all([controller.start(), controller.start()]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][0]).toBe('/api/game-stats/simulations');
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'POST', body: JSON.stringify(input) });
    expect(presenter.getViewModel().active).toBe(true);
    fetch.mockResolvedValueOnce(reply({ ...running, config: input, status: 'completed', completed: 1, winsB: 1 }));
    await controller.poll();
    await controller.poll();
    expect(fetch.mock.calls[2][0]).toBe('/api/game-stats/simulations/campaign-1');
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(presenter.getViewModel()).toMatchObject({ active: false, campaign: { winsB: 1 } });
  });

  it('reprend le suivi au retour, ignore un bilan périmé après arrêt et conserve les interruptions', async () => {
    const { simulationController: controller, simulationPresenter: presenter, fetch } = studio();
    fetch.mockResolvedValueOnce(reply({ ...options, current: running }));
    await controller.load();
    let resolve!: (response: Response) => void;
    fetch.mockReturnValueOnce(new Promise<Response>(done => { resolve = done; }));
    const pending = controller.poll();
    await controller.poll();
    await controller.start();
    fetch.mockResolvedValueOnce(reply({ ...running, status: 'stopping' }));
    await controller.stop();
    expect(fetch.mock.calls[2][0]).toBe('/api/game-stats/simulations/campaign-1/stop');
    expect(fetch.mock.calls[2][1]?.method).toBe('POST');
    resolve(reply(running));
    await pending;
    expect(presenter.getViewModel()).toMatchObject({ active: true, campaign: { status: 'stopping' } });
    fetch.mockResolvedValueOnce(reply({ ...running, status: 'stopped', interrupted: 1 }));
    await controller.poll();
    expect(presenter.getViewModel()).toMatchObject({ active: false, campaign: { interrupted: 1, completed: 0 } });
  });

  it('refuse les identifiants absents et les paramètres hors limites avant le POST', async () => {
    const { simulationController: controller, simulationPresenter: presenter, fetch } = studio();
    fetch.mockResolvedValueOnce(reply({ ...options, bots: [options.bots[0]] }));
    await controller.load();
    expect(presenter.getViewModel().config?.players[1].botId).toBe('');
    await controller.start();
    expect(presenter.getViewModel().error).toContain('disponibles');
    const valid = { ...config, players: [config.players[0], config.players[0]] } as const;
    for (const patch of [{ games: 0 }, { games: 301 }, { games: 1.5 }, { budgetMs: 99 }, { budgetMs: 10001 }]) {
      presenter.edit({ ...valid, ...patch });
      await controller.start();
      expect(presenter.getViewModel().error).toContain('Vérifiez');
    }
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('affiche une panne serveur ou un contrat invalide sans annoncer un démarrage', async () => {
    const { simulationController: controller, simulationPresenter: presenter, fetch } = studio();
    fetch.mockResolvedValueOnce(reply(options))
      .mockResolvedValueOnce(Response.json({ success: false, error: { code: 'offline', message: 'MongoDB indisponible' } }, { status: 503 }))
      .mockResolvedValueOnce(reply({ status: 'running' }));
    await controller.load();
    await controller.start();
    expect(presenter.getViewModel()).toMatchObject({ active: false, error: 'MongoDB indisponible' });
    await controller.start();
    expect(presenter.getViewModel().error).toContain('invalides');
  });

  it('conserve les couples et la campagne dans le bilan, les confrontations, la pagination et l’actualisation', async () => {
    const { comparisonController: controller, comparisonPresenter: presenter, fetch } = studio();
    const player = config.players[0];
    const matchup = campaignMatchup({ ...running, config: { ...config, players: [player, player] } });
    expect(matchupProblem(matchup)).toBeUndefined();
    expect(matchupProblem({ ...matchup, commanderA: undefined })).toBeDefined();
    expect(matchupProblem({ botA: 'same', botB: 'same' })).toBeDefined();
    expect(matchupProblem({ botA: 'v4', botB: 'v5' })).toBeUndefined();
    const stats = { ...player, wins: 1, losses: 0, winRatePercent: 100, decisiveWinRatePercent: 100 };
    const comparison = {
      mode: 'bot-vs-bot', totalGames: 1, finishedGames: 1, decidedGames: 1, draws: 0, inProgressGames: 0,
      interruptedGames: 0, bots: [stats, { ...stats, wins: 0, losses: 1, winRatePercent: 0, decisiveWinRatePercent: 0 }],
    };
    const page = { items: [], total: 0, page: 2, pageSize: 50, totalPages: 0 };
    fetch.mockImplementation(async url => reply(String(url).includes('/bots/compare') ? comparison : page));
    await controller.compare(matchup);
    await controller.loadMatches(2, 'finished');
    await controller.refresh();
    expect(presenter.getViewModel().comparison).toEqual(comparison);
    expect(fetch).toHaveBeenCalledTimes(5);
    for (const [url] of fetch.mock.calls) {
      const params = new URL(String(url), 'http://studio').searchParams;
      expect(Object.fromEntries(params)).toMatchObject({
        campaignId: 'campaign-1', botA: player.botId, botB: player.botId, commanderA: 'Safari', commanderB: 'Safari',
      });
    }
    expect(String(fetch.mock.calls[4][0])).toContain('page=2');
    expect(String(fetch.mock.calls[4][0])).toContain('status=finished');
  });

  it.each(['online', 'human-vs-bot'])('distingue la défaite par déconnexion d’une interruption sans vainqueur en mode %s', async mode => {
    const { statsController: controller, statsPresenter: presenter, fetch } = studio();
    const player = { commanderId: 'Safari', commanderName: null, controller: 'human', botId: null, healthPoints: 5, rawHealthPoints: 5 };
    const opponent = mode === 'online' ? player : { ...player, controller: 'bot', botId: 'heuristic-v5' };
    const game = {
      gameId: 'game-1', mode, status: 'finished', reason: 'disconnect', startedAt: '', updatedAt: '',
      endedAt: '', durationMinutes: 2, turnCount: 3, result: { outcome: 'win', winnerId: 'B', loserId: 'A' },
      players: [{ ...player, playerId: 'A' }, { ...opponent, playerId: 'B' }],
    };
    const interrupted = { ...game, gameId: 'game-2', status: 'interrupted', reason: 'removed', result: null };
    const items = [game, interrupted];
    fetch.mockResolvedValueOnce(reply({ items, total: 2, page: 1, pageSize: 50, totalPages: 1 }))
      .mockResolvedValueOnce(reply(game))
      .mockResolvedValueOnce(Response.json({ success: false, error: { code: 'DUEL_UNAVAILABLE' } }, { status: 404 }));

    await controller.load();
    expect(presenter.getViewModel()).toMatchObject({ status: 'ready', games: items });
    await controller.select(game.gameId);
    expect(presenter.getViewModel()).toMatchObject({ detailStatus: 'ready', selectedGame: game });
  });

  it('envoie uniquement les quatre paramètres actuels pour 100 parties avec grilles identiques', async () => {
    const { simulationController: controller, simulationPresenter: presenter, fetch } = studio();
    const oldCampaign: Campaign = { ...running, status: 'completed', completed: 2, winsA: 1, winsB: 1 };
    fetch.mockResolvedValueOnce(reply({ ...options, current: oldCampaign }));
    await controller.load();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(presenter.getViewModel().campaign).toEqual(oldCampaign);
    expect(presenter.getViewModel().active).toBe(false);
    const cfg100 = { players: config.players, games: 100, initialGridMode: 'shared', budgetMs: config.budgetMs } as const;
    presenter.edit(cfg100);
    const campaign100: Campaign = { ...running, config: cfg100 };
    fetch.mockResolvedValueOnce(reply(campaign100));
    await controller.start();
    expect(fetch).toHaveBeenCalledTimes(2);
    const [url, init] = fetch.mock.calls[1];
    expect(url).toBe('/api/game-stats/simulations');
    expect(init?.method).toBe('POST');
    const body = JSON.parse(init?.body as string);
    expect(Object.keys(body).sort()).toEqual(['budgetMs', 'games', 'initialGridMode', 'players'].sort());
    expect(body).not.toHaveProperty('seed');
    expect(body).not.toHaveProperty('swapSeats');
    expect(body.games).toBe(100);
    expect(body.initialGridMode).toBe('shared');
  });

  it('accepte 1, 101 et 300 parties et transmet chaque nombre dans le POST', async () => {
    const { simulationController: controller, simulationPresenter: presenter, fetch } = studio();
    fetch.mockResolvedValueOnce(reply(options));
    await controller.load();
    const base = { players: config.players, initialGridMode: 'shared' as const, budgetMs: config.budgetMs };
    for (const games of [1, 101, 300] as const) {
      const cfg = { ...base, games };
      presenter.edit(cfg);
      fetch.mockResolvedValueOnce(reply({ ...running, config: cfg }));
      await controller.start();
      expect(presenter.getViewModel().error).toBeUndefined();
      expect(presenter.getViewModel().active).toBe(true);
      fetch.mockResolvedValueOnce(reply({ ...running, config: cfg, status: 'completed', completed: games }));
      await controller.poll();
    }
    const simPosts = fetch.mock.calls.filter(([url]) => url === '/api/game-stats/simulations');
    expect(simPosts.map(([, init]) => JSON.parse(init?.body as string).games)).toEqual([1, 101, 300]);
  });

  it('lit l’historique sans campagne et retrouve les participants de campagne par identifiant', async () => {
    const { statsController: controller, statsPresenter: presenter, fetch } = studio();
    const player = { ...config.players[0], commanderName: null, controller: 'bot', healthPoints: 5, rawHealthPoints: 5 };
    const game = {
      gameId: 'game-1', mode: 'bot-vs-bot', status: 'finished', reason: 'combat', startedAt: '', updatedAt: '',
      endedAt: '', durationMinutes: 1, turnCount: 2, result: { outcome: 'draw' },
      players: [{ ...player, playerId: 'B' }, { ...player, playerId: 'A' }],
    };
    fetch.mockResolvedValueOnce(reply(game))
      .mockResolvedValueOnce(Response.json({ success: false, error: { code: 'DUEL_UNAVAILABLE' } }, { status: 404 }))
      .mockResolvedValueOnce(reply({ items: [{ ...game, campaignId: 'campaign-1' }], total: 1, page: 1, pageSize: 50, totalPages: 1 }));
    await controller.select(game.gameId);
    const old = presenter.getViewModel().selectedGame!;
    expect(readingLabel(old, old.players[0])).toBe('IA v4 · Joueur 1');
    await controller.load({ campaignId: 'campaign-1' });
    expect(fetch.mock.calls[1][0]).toBe('/api/analytics/v1/duels/game-1');
    expect(fetch.mock.calls[2][0]).toBe('/api/game-stats?campaignId=campaign-1');
    const match = presenter.getViewModel().games[0];
    expect(readingLabel(match, match.players[0])).toBe('B · IA v4');
  });
});
