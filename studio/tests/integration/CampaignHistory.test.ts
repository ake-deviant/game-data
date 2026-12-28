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
const page = (items: unknown[], number = 1, totalPages = 1) => reply({ items, page: number, total: items.length, pageSize: 100, totalPages });
function setup() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return { ...gameStatsComposition(), fetch };
}
afterEach(() => vi.unstubAllGlobals());

describe('Retrouver un duel de bots', () => {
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
