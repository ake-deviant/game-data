import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AnalyticsView } from '../../apps/web-react/src/ui/AnalyticsView';
import { ReadAnalytics, type ConfrontationAnalysis, type RecordedGame } from '@game-data/application';
import { gameStatsComposition } from '../../apps/web-react/src/composition/gameStatsComposition';
import { HttpAnalyticsReader } from '../../apps/web-react/src/adapters/HttpAnalyticsReader';

const period = { fromInclusive: '2026-12-01T00:00:00Z', toExclusive: '2026-12-08T00:00:00Z' };
const pair = { rulesetVersion: 'demo-rules-1', catalogVersion: 'demo-catalog-1' };
const selection = { ...period, ...pair };
const versions = { items: [pair], historyOnlyGames: 12 };
const totals = { winsA: 135, winsB: 165, draws: 60, interruptions: 1 };
const sample: ConfrontationAnalysis = {
  report: {
    schemaVersion: '1.0.0', metricVersion: 'decisive-win-rate-v1', synthetic: true,
    generatedAt: '2026-12-08T06:00:00Z', period, mode: 'online', population: 'human-vs-human',
    ...pair, includedEndReasons: ['combat'], seatScope: 'both',
    items: [
      { commanderA: 'demo-01', commanderB: 'demo-02', completedGames: 120, winsA: 55, winsB: 45, draws: 20, decisiveGames: 100 },
      { commanderA: 'demo-01', commanderB: 'demo-03', completedGames: 240, winsA: 80, winsB: 120, draws: 40, decisiveGames: 200 },
    ],
  },
  quality: {
    completeGames: 360, incompleteGames: 0, historyOnlyGames: 12, mismatchedGames: 0,
    forfeits: 1, disconnects: 1, interruptions: 1, mirrors: 1, duplicates: 2, dropped: 0, pending: 0,
  },
  reconciliation: { facts: totals, gameResults: totals },
};

// Référence indépendante, uniquement pour la recette. Les bilans historiques n'ont pas de version.
function syntheticResults(): RecordedGame[] {
  const games: RecordedGame[] = [];
  for (const [opponent, size, winsA, winsB] of [['demo-02', 120, 55, 45], ['demo-03', 240, 80, 120]] as const) {
    for (let i = 0; i < size; i++) {
      const base = { commanderName: null, controller: 'human', botId: null, healthPoints: 5, rawHealthPoints: null } as const;
      const a = { ...base, commanderId: 'demo-01', playerId: i % 2 ? 'right' : 'left' };
      const b = { ...base, commanderId: opponent, playerId: i % 2 ? 'left' : 'right' };
      games.push({
        gameId: opponent + '-' + i, mode: 'online', status: 'finished', reason: 'combat',
        startedAt: period.fromInclusive, updatedAt: period.fromInclusive, endedAt: period.fromInclusive,
        turnCount: 1, durationMinutes: null, players: i % 2 ? [b, a] : [a, b],
        result: i >= winsA + winsB ? { outcome: 'draw' }
          : { outcome: 'win', winnerId: i < winsA ? a.playerId : b.playerId, loserId: i < winsA ? b.playerId : a.playerId },
      });
    }
  }
  const base = games[0];
  return [...games,
    { ...base, gameId: 'interruption', status: 'interrupted', reason: 'removed', result: null },
    { ...base, gameId: 'forfait', reason: 'forfeit' }, { ...base, gameId: 'déconnexion', reason: 'disconnect' },
    { ...base, gameId: 'miroir', players: [base.players[0], { ...base.players[1], commanderId: 'demo-01' }] },
    { ...base, gameId: 'limite', endedAt: period.toExclusive },
    { ...base, gameId: 'simulation', mode: 'bot-vs-bot', campaignId: 'campaign-1' },
    games[0], games[1],
  ];
}

function setup() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return { fetch, controller: gameStatsComposition().analyticsController, reader: new ReadAnalytics(new HttpAnalyticsReader()) };
}
const reply = (data: unknown) => Response.json({ success: true, data });
afterEach(() => vi.unstubAllGlobals());

describe('Confrontations v1 du Studio', () => {
  it('retrouve le bilan fictif malgré les variations d’ordre des joueurs et les doublons', async () => {
    const { fetch, controller } = setup();
    fetch.mockResolvedValueOnce(reply(versions)).mockResolvedValueOnce(reply(sample));
    controller.changePeriod(period);
    await controller.loadVersions();
    await controller.select(0);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/analytics/v1/versions?' + new URLSearchParams(period),
      '/api/analytics/v1/confrontations?' + new URLSearchParams(selection),
    ]);
    expect(fetch.mock.calls[0][1]?.headers).toEqual({ 'X-WHL-Analytics-Read': '1' });
    const result = controller.getViewModel().result!;
    expect(result.report).toEqual(sample.report);
    expect(result.reconciled).toBe(true);
    expect(result.rows[0].decisiveWinRateA).toBe(55);
    expect(result.rows[0].winRateA?.toFixed(1)).toBe('45.8');
    expect(result.rows[1].decisiveWinRateA).toBe(40);
    const markup = renderToStaticMarkup(createElement(AnalyticsView, { controller, onGame: vi.fn(), onGames: vi.fn() }));
    expect(markup).toContain('DÉMONSTRATION FICTIVE');
    expect(markup).not.toMatch(/si[èe]ge|seat/i);
    expect(markup).toContain('55 %');
    expect(markup).toContain('45,8 %');
    const games = Array.from(new Map(syntheticResults().reverse().map(g => [g.gameId, g])).values())
      .filter(g => g.mode === 'online' && g.endedAt && g.endedAt >= period.fromInclusive && g.endedAt < period.toExclusive
        && g.players.every(p => p.controller === 'human') && g.players[0].commanderId !== g.players[1].commanderId);
    const observed = { winsA: 0, winsB: 0, draws: 0, interruptions: games.filter(g => g.status === 'interrupted').length };
    for (const row of result.rows) {
      const matches = games.filter(g => g.reason === 'combat' && g.players.some(p => p.commanderId === row.commanderB));
      const winners = matches.map(g => {
        const outcome = g.result;
        if (outcome?.outcome === 'win') return g.players.find(p => p.playerId === outcome.winnerId)?.commanderId;
        return null;
      });
      const winsA = winners.filter(id => id === row.commanderA).length;
      const winsB = winners.filter(id => id === row.commanderB).length;
      const draws = winners.filter(id => id === null).length;
      expect(row).toMatchObject({ completedGames: matches.length, winsA, winsB, draws, decisiveGames: winsA + winsB });
      observed.winsA += winsA;
      observed.winsB += winsB;
      observed.draws += draws;
    }
    expect(result.reconciliation).toEqual({ facts: observed, gameResults: observed });
  });

  it('affiche les historiques seuls et ne sollicite aucune confrontation sans version', async () => {
    const { fetch, controller } = setup();
    fetch.mockResolvedValueOnce(reply({ items: [], historyOnlyGames: 12 }));
    await controller.loadVersions();
    await controller.select(0);
    expect(controller.getViewModel()).toMatchObject({ status: 'ready', versions: { items: [], historyOnlyGames: 12 } });
    expect(renderToStaticMarkup(createElement(AnalyticsView, { controller, onGame: vi.fn(), onGames: vi.fn() }))).toContain('Aucune paire de versions');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('ignore les résultats tardifs et efface les données lors du changement de période', async () => {
    const { fetch, controller } = setup();
    fetch.mockResolvedValueOnce(reply(versions)).mockResolvedValueOnce(reply(sample));
    controller.changePeriod(period);
    await controller.loadVersions();
    const pending = controller.select(0);
    controller.changePeriod({ ...period, fromInclusive: '2026-12-02T00:00:00Z' });
    await pending;
    expect(controller.getViewModel().result).toBeUndefined();
    expect(controller.getViewModel().versions).toBeUndefined();
  });

  it('distingue les nuls, les écarts compensés, les bilans incomplets et les différences de totaux', async () => {
    const { fetch, reader } = setup();
    const draws = { ...sample.report.items[0], winsA: 0, winsB: 0, decisiveGames: 0, draws: 120 };
    const drawnBalance = { ...totals, winsA: 0, winsB: 0, draws: 120 };
    fetch.mockResolvedValueOnce(reply({ ...sample, report: { ...sample.report, items: [draws] },
      reconciliation: { facts: drawnBalance, gameResults: drawnBalance },
      quality: { ...sample.quality, completeGames: 120 } }));
    const result = await reader.confrontations(selection);
    expect(result.rows[0]).toMatchObject({ decisiveWinRateA: null, winRateA: 0 });
    expect(result.reconciled).toBe(true);
    for (const change of [
      { quality: { ...sample.quality, mismatchedGames: 2 } }, { quality: { ...sample.quality, incompleteGames: 1 } },
      { reconciliation: { facts: totals, gameResults: { ...totals, draws: 59 } } },
      { reconciliation: { facts: drawnBalance, gameResults: drawnBalance } },
    ]) {
      fetch.mockResolvedValueOnce(reply({ ...sample, ...change }));
      expect((await reader.confrontations(selection)).reconciled).toBe(false);
    }
  });

  it('refuse les incohérences, les champs sensibles et les autres populations', async () => {
    const { fetch, reader } = setup();
    const row = sample.report.items[0];
    for (const change of [
      { catalogVersion: 'other' }, { metricVersion: 'other' }, { schemaVersion: '2' }, { population: 'bot-vs-bot' },
      { period: { ...period, fromInclusive: '2026-12-03T00:00:00Z' } }, { includedEndReasons: ['forfeit'] },
      { items: [{ ...row, gameId: 'secret' }] }, { items: [{ ...row, winsA: -1 }] }, { items: [] },
      { items: [row, row, row] }, { items: [{ ...row, commanderB: row.commanderA }, sample.report.items[1]] },
      { items: [{ ...row, winsB: 42 }, sample.report.items[1]] },
    ]) {
      fetch.mockResolvedValueOnce(reply({ ...sample, report: { ...sample.report, ...change } }));
      await expect(reader.confrontations(selection)).rejects.toThrow();
    }
  });

  it('tolère les millisecondes, accepte 31 jours et refuse les filtres vides ou invalides avant lecture', async () => {
    const { fetch, reader } = setup();
    fetch.mockResolvedValueOnce(reply(versions));
    await reader.versions({ ...period, toExclusive: '2027-01-01T00:00:00.000Z' });
    for (const change of [
      { fromInclusive: period.toExclusive }, { toExclusive: '2027-01-01T00:00:00.001Z' },
      { fromInclusive: '2026-02-31T00:00:00Z' }, { fromInclusive: '2026-12-01T00:00:00+01:00' },
      { catalogVersion: '' }, { rulesetVersion: 'a/b' }, { rulesetVersion: 'a'.repeat(129) },
    ]) await expect(reader.confrontations({ ...selection, ...change })).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
