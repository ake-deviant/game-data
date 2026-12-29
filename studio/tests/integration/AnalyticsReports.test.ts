import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReadAnalytics } from '@game-data/application';
import { AnalyticsView } from '../../apps/web-react/src/ui/AnalyticsView';
import { gameStatsComposition } from '../../apps/web-react/src/composition/gameStatsComposition';
import { HttpAnalyticsReader } from '../../apps/web-react/src/adapters/HttpAnalyticsReader';
import human from '../fixtures/analytics/insights.v1.exemple.json';
import simulation from '../fixtures/analytics/insights.bots.v1.exemple.json';
import journeys from '../fixtures/analytics/journeys.v1.exemple.json';
import shared from '../fixtures/analytics/confrontations.v1.exemple.json';

const { period, rulesetVersion, catalogVersion } = human;
const versions = { items: [{ rulesetVersion, catalogVersion }], historyOnlyGames: 0 };
const selection = { ...period, rulesetVersion, catalogVersion };
const campaign = { ...selection, campaignId: simulation.campaignId };
const reply = (data: unknown) => Response.json({ success: true, data });
function setup() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  const controller = gameStatsComposition().analyticsController;
  controller.changePeriod(period);
  return { controller, fetch, reader: new ReadAnalytics(new HttpAnalyticsReader()),
    render: () => renderToStaticMarkup(createElement(AnalyticsView, { controller, onGame: vi.fn(), onGames: vi.fn() })) };
}

afterEach(() => vi.unstubAllGlobals());

describe('Bilans analytiques privés', () => {
  it('navigue entre les mesures du même instantané, puis repart sur un bilan humain indépendant', async () => {
    const { fetch, controller, render } = setup();
    fetch.mockResolvedValueOnce(reply(versions)).mockResolvedValueOnce(reply(human));
    await controller.loadVersions();
    await controller.changeSection('pace');
    await controller.select(0);
    expect(String(fetch.mock.calls[1][0])).toBe('/api/analytics/v1/insights?' + new URLSearchParams(selection));
    const pace = render();
    expect(pace).not.toMatch(/si[èe]ge|seat/i);
    for (const text of ['85,7 %', '300 sur 350', 'Durée inconnue · 10', '5,1 %', '100 sur 1950',
      '23,4 min', 'insights-v1', shared.generatedAt, 'DÉMONSTRATION FICTIVE']) expect(pace).toContain(text);
    await controller.changeSection('quality');
    expect(render()).toContain('83,3 %');
    expect(render()).toContain('Lacunes de séquence');
    await controller.changeSection('balance');
    expect(render()).toContain('25 %');
    expect(render()).toContain('turn-close');
    expect(render()).not.toMatch(/si[èe]ge|seat/i);
    expect(render()).toContain('Inconnu');
    expect(render()).not.toContain('Lacunes de séquence');
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const unsubscribe = controller.subscribe(() => {
      const state = controller.getViewModel();
      if (state.section === 'confrontations') expect(state.insights).toBeUndefined();
    });
    await controller.changeSection('confrontations');
    unsubscribe();
    expect(render()).toContain('Réduisez la période');
    expect(render()).not.toContain('turn-close');
  });

  it('retrouve tous les chiffres partageables avec le même périmètre et les mêmes effectifs', async () => {
    const { fetch, reader } = setup();
    fetch.mockResolvedValueOnce(reply(human));
    const { report, matchups } = await reader.insights(selection);
    expect(report).toMatchObject({ period: shared.period, rulesetVersion: shared.rulesetVersion,
      catalogVersion: shared.catalogVersion, population: shared.population, synthetic: shared.synthetic,
      completedGames: 360, campaignId: null, bots: null });
    expect(matchups.map(row => ({ commanderA: row.commanderA, commanderB: row.commanderB, completedGames: row.completedGames,
      winsA: row.winsA, winsB: row.winsB, draws: row.draws, decisiveGames: row.decisions }))).toEqual(shared.items);
    expect(matchups.map(row => [row.decisiveA, row.globalA?.toFixed(1)])).toEqual([[55, '45.8'], [40, '33.3']]);
  });

  it('regroupe les confrontations avant le calcul des taux, indépendamment de l’ordre des joueurs', async () => {
    const { reader, fetch } = setup();
    const [a, b] = simulation.balance.matchups;
    const load = (matchups: unknown[]) => {
      fetch.mockResolvedValueOnce(reply({ ...simulation, balance: { ...simulation.balance, matchups } }));
      return reader.insights(campaign);
    };
    const first = { ...a, grid: 'grid-first', winsA: 0, winsB: 3 };
    for (const rows of [[first, b], [b, first]]) {
      const { matchups } = await load(rows);
      expect(matchups).toMatchObject([{ completedGames: 5, decisions: 4, winsA: 1, winsB: 3, draws: 1,
        decisiveA: 25, decisiveB: 75, globalA: 20, globalB: 60 }]);
      expect(matchups[0]).not.toHaveProperty('seatA');
      expect(matchups[0]).not.toHaveProperty('grid');
    }
    for (const change of [{ levelA: 1 }, { levelB: 1 }, { commanderB: 'other' }]) {
      expect((await load([first, { ...b, ...change }])).matchups).toHaveLength(2);
    }
    await expect(load([{ ...first, winsB: 2 }, { ...b, winsB: 1 }])).rejects.toThrow();
  });

  it('isole la campagne et conserve les résultats attribués aux bots dans les anciens bilans', async () => {
    const { controller, fetch, render } = setup();
    controller.changeSource('simulation');
    await controller.loadVersions();
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockResolvedValueOnce(reply(versions)).mockResolvedValueOnce(reply(simulation));
    controller.changeCampaign(campaign.campaignId);
    await controller.loadVersions();
    await controller.select(0);
    for (const [url] of fetch.mock.calls) expect(new URL(String(url), 'http://localhost').searchParams.get('campaignId')).toBe('demo-sim');
    expect(render()).toContain('4 sur 5');
    expect(render()).not.toMatch(/si[èe]ge|seat|inversion|paires|appariées/i);
    expect(render()).toContain('heuristic-v1');
    expect(render()).toContain('33,3 %');
    await controller.changeSection('balance');
    expect(render()).toContain('<td>demo-01</td><td>demo-02</td><td>5</td><td>2</td><td>2</td><td>1</td>');
    expect(render()).not.toMatch(/si[èe]ge|seat/i);
    await controller.changeSection('pace');
    expect(render()).toContain('Indisponible');
    expect(render()).not.toContain('Cible de 25 min');
    expect(controller.getViewModel().insights).toMatchObject({ expiryRate: null, inRange: null, returnRate: null });
    controller.changeCampaign('new');
    expect(controller.getViewModel().versions).toBeUndefined();
    expect(controller.getViewModel().insights).toBeUndefined();
  });

  it('écarte les réponses tardives au changement de source, présente les parcours par réception', async () => {
    const { controller, fetch, render } = setup();
    fetch.mockResolvedValueOnce(reply(versions)).mockResolvedValueOnce(reply(human)).mockResolvedValueOnce(reply(journeys));
    await controller.loadVersions();
    await controller.changeSection('quality');
    const pending = controller.select(0);
    controller.changeSource('client');
    await controller.loadJourneys();
    await pending;
    expect(controller.getViewModel().insights).toBeUndefined();
    expect(fetch.mock.calls[2][0]).toBe('/api/analytics/v1/journeys?' + new URLSearchParams(period));
    for (const text of ['14 événements reçus', 'Tentatives incomplètes · 0', 'demo-tutorial', '0 ms', 'demo-puzzle', 'Déblocage']) {
      expect(render()).toContain(text);
    }
    controller.changePeriod({ ...period, toExclusive: period.fromInclusive });
    expect(controller.getViewModel().journeys).toBeUndefined();
    await controller.loadJourneys();
    expect(render()).toContain('role="alert"');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('refuse les erreurs de source, d’effectif, de couverture et les champs privés', async () => {
    const { reader, fetch } = setup();
    const [first, second] = human.balance.matchups;
    for (const change of [
      { campaignId: 'bot' }, { population: 'bot-vs-bot' }, { bots: simulation.bots }, { catalogVersion: 'new' },
      { metricVersion: 'v2' }, { schemaVersion: '1.0.1' }, { gameId: 'private' },
      { pace: { ...human.pace, meanMinutes: null } }, { pace: { ...human.pace, durationKnown: 351 } },
      { pace: { ...human.pace, timedSeatTurns: 0 } }, { pace: { ...human.pace, spClosuresChecked: 1 } },
      { quality: { ...human.quality, withTurnFacts: 361 } }, { quality: { ...human.quality, resumedEpisodes: 13 } },
      { balance: { ...human.balance, matchups: [first, first, first] } },
      { balance: { ...human.balance, matchups: [{ ...first, seatA: 3 }, second] } },
      { balance: { ...human.balance, matchups: [{ ...first, commanderB: first.commanderA }, second] } },
      { balance: { ...human.balance, recruitment: [{ ...human.balance.recruitment[0], usedEligibleSeatTurns: 81 }] } },
    ]) {
      fetch.mockResolvedValueOnce(reply({ ...human, ...change }));
      await expect(reader.insights(selection)).rejects.toThrow();
    }
    for (const change of [{ campaignId: 'other' }, { bots: null },
      { bots: { ...simulation.bots, unpairedGames: 0 } }, { bots: { ...simulation.bots, items: [] } }]) {
      fetch.mockResolvedValueOnce(reply({ ...simulation, ...change }));
      await expect(reader.insights(campaign)).rejects.toThrow();
    }
  });

  it('accepte les miroirs de bots, distingue absence de décision et zéro victoire', async () => {
    const { controller, render, fetch } = setup();
    const matchups = simulation.balance.matchups.map(row => ({ ...row, commanderB: row.commanderA,
      draws: row.completedGames, winsA: 0, winsB: 0 }));
    controller.changeSource('simulation');
    controller.changeCampaign(campaign.campaignId);
    fetch.mockResolvedValueOnce(reply(versions)).mockResolvedValueOnce(reply({ ...simulation, balance: { ...simulation.balance, matchups } }));
    await controller.loadVersions();
    await controller.select(0);
    expect(controller.getViewModel().insights?.matchups[0]).toMatchObject({ globalA: 0, decisiveA: null });
    await controller.changeSection('balance');
    expect(render()).toContain('<td>demo-01</td><td>demo-01</td><td>5</td><td>0</td><td>0</td><td>5</td>');
    expect(render()).not.toMatch(/Duels avec le même commandant|grille|si[èe]ge|seat/i);
  });

  it('contrôle le vocabulaire du client, les effectifs et l’absence de données individuelles', async () => {
    const { reader, fetch } = setup();
    const one = { ...journeys, receivedEvents: 1, incompleteAttempts: 1 };
    const row = journeys.items[0];
    for (const change of [{ kind: 'puzzle', stage: 'partial' }, { kind: 'spectator', stage: 'progress' },
      { kind: 'tutorial', stage: 'hint' }, { kind: 'error', stage: 'network' }]) {
      fetch.mockResolvedValueOnce(reply({ ...one, items: [{ ...row, ...change }] }));
      expect((await reader.journeys(period)).items[0]).toMatchObject(change);
    }
    for (const change of [{ sessionId: 'private' }, { stage: 'partial' }, { attempts: 2 }, { events: 0 },
      { kind: 'unknown' }, { stage: 'exited' }, { clientVersion: 'version/1' }]) {
      fetch.mockResolvedValueOnce(reply({ ...one, items: [{ ...row, ...change }] }));
      await expect(reader.journeys(period)).rejects.toThrow();
    }
    for (const status of [400, 403, 503]) {
      fetch.mockResolvedValueOnce(new Response('private', { status }));
      await expect(reader.journeys(period)).rejects.toThrow(/Filtres|Accès|indisponible/);
    }
  });
});
