import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { gameStatsComposition } from '../../apps/web-react/src/composition/gameStatsComposition';
import { GameReport } from '../../apps/web-react/src/ui/GameReport';
import fixture from '../fixtures/analytics/duel.v1.exemple.json';
import sample from '../fixtures/analytics/insights.bots.v1.exemple.json';

const { gameId, campaignId, turnCount, turns } = fixture.data;
const base = { commanderId: 'Safari', commanderName: 'Safari', controller: 'bot' };
const game = {
  gameId, campaignId, turnCount, mode: 'bot-vs-bot', status: 'finished', reason: 'combat',
  startedAt: '2026-12-01T23:59:30Z', endedAt: '2026-12-02T00:00:33Z', updatedAt: '2026-12-02T00:00:33Z',
  durationMinutes: 1.05, result: { outcome: 'win', winnerId: 'B', loserId: 'A' },
  players: [{ ...base, playerId: 'B', botId: 'heuristic-v5', healthPoints: 5, rawHealthPoints: 5 },
    { ...base, playerId: 'A', botId: 'heuristic-v4', healthPoints: 0, rawHealthPoints: -1 }],
};
const reply = (data: unknown) => Response.json({ success: true, data });
const missing = (code = 'DUEL_UNSUPPORTED') => Response.json({ success: false, error: { code } }, { status: 404 });
const page = { items: [game], total: 1, totalPages: 1, page: 1, pageSize: 2 };
const version = { rulesetVersion: sample.rulesetVersion, catalogVersion: sample.catalogVersion };
const combined = {
  ...sample, campaignId, completedGames: 1,
  period: { fromInclusive: '2026-12-02T00:00:00Z', toExclusive: '2026-12-03T00:00:00Z' },
  quality: { ...sample.quality, withEngineFacts: 1, withManifest: 1 },
  bots: { pairedGames: 0, unpairedGames: 1, items: [] },
  balance: {
    matchups: [{ ...sample.balance.matchups[0], commanderA: 'Safari', commanderB: 'Safari', completedGames: 1, winsB: 0 }],
    resources: [{ resource: 'SP', cause: 'turn-close', gained: 7, spent: 0, changes: 2 },
      { resource: 'SP', cause: 'skill', gained: 0, spent: 5, changes: 1 },
      { resource: 'moves', cause: 'cascade', gained: 2, spent: 0, changes: 1 }],
    recruitment: [{ option: 'recruit-free', eligibleSeatTurns: 3, accessibleSeatTurns: 3, usedEligibleSeatTurns: 1 }],
  },
};

function setup(record: unknown = game) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(reply(record));
  vi.stubGlobal('fetch', fetch);
  const { statsController, statsPresenter } = gameStatsComposition();
  return {
    fetch, controller: statsController,
    load: async () => { await statsController.select(gameId); return statsPresenter.getViewModel().report; },
    render: (pseudos?: ReadonlyMap<string, string>) => {
      const { selectedGame, report } = statsPresenter.getViewModel();
      return renderToStaticMarkup(createElement(GameReport, { game: selectedGame!, report, pseudos, onCampaign: vi.fn() }));
    },
  };
}
afterEach(() => vi.unstubAllGlobals());

describe('Bilan d’un duel enregistré', () => {
  const humans = game.players.map(p => ({ ...p, controller: 'human', botId: null }));
  const online = { ...game, mode: 'online', reason: 'disconnect', campaignId: null, players: humans };
  const unknown = turns[0].seats.map(s => Object.fromEntries(Object.keys(s).map(k => [k, k === 'seat' ? s.seat : null])));
  const gap = { turnNumber: 2, seats: unknown, source: 'none', attackObserved: false };
  const partial = { ...fixture.data, campaignId: null, quality: { ...fixture.data.quality, complete: false, observedTurns: 1 },
    turns: [{ ...turns[0], source: 'replay', attackObserved: true }, gap] };

  it('ignore le journal arrivé après la fermeture et la sélection d’une autre ligne', async () => {
    const { fetch, load, controller, render } = setup(online);
    let finish!: (response: Response) => void;
    fetch.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(reply({ ...game, gameId: 'second' }))
      .mockResolvedValueOnce(reply({ ...fixture.data, gameId: 'second' }));
    const previous = load();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    controller.clearDetail();
    await controller.select('second');
    finish(reply(partial));
    await previous;
    const html = render();
    expect(html).toContain('heuristic-v4 perd 7 PV');
    expect(html).not.toMatch(/déconnexion|Relecture|Bilan partiel/);
  });

  it('borne la fenêtre des PV à 100 tours dans une partie de 10 000 tours', async () => {
    const { fetch, load, render } = setup({ ...online, turnCount: 10_000 });
    const long = Array.from({ length: 10_000 }, (_, i) => ({ ...(i === 9999 ? partial.turns[0] : gap), turnNumber: i + 1 }));
    fetch.mockResolvedValueOnce(reply({ ...partial, turnCount: long.length, turns: long }));
    expect((await load())?.kind).toBe('turns');
    const html = render();
    expect(html).toContain('du tour 9901 au tour 10000');
    expect(html.match(/<rect /g)).toHaveLength(100);
    expect(html).toContain('sur 1/10000 tours');
  });

  it('conserve le résultat par déconnexion et signale les totaux partiels pour chaque humain', async () => {
    const { fetch, load, render } = setup(online);
    fetch.mockResolvedValueOnce(reply(partial));
    expect(await load()).toMatchObject({ kind: 'turns', data: {
      campaignId: null, coverage: [{ healthLost: 1 }, { matches: 1 }],
      turns: [{ source: 'replay', attackObserved: true }, gap],
    } });
    const html = render(new Map([['B', 'Lune'], ['A', 'Soleil']]));
    for (const label of ['Victoire de Lune', 'Fin par déconnexion', 'Soleil', 'sur 1/2 tours', 'Relecture',
      'Attaque de fin de tour observée', 'Bilan partiel']) expect(html).toContain(label);
    expect(html).not.toMatch(/bot-demo|campaign-demo|campagnes de bots|passe devant/);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['online', 'interrupted', 'removed', 'archive'],
    ['human-vs-bot', 'finished', 'combat', 'replay'],
    ['local', 'finished', 'forfeit', 'mixed'],
    ['restored', 'finished', null, 'archive'],
    ['tutorial', 'finished', 'combat', 'engine'],
    ['unknown', 'interrupted', null, 'archive'],
    ['bot-vs-bot', 'finished', 'combat', 'engine'],
  ])('interroge la fiche %s, %s, %s sans campagne', async (mode, status, reason, source) => {
    const { fetch, load, render } = setup({ ...online, mode, status, reason, campaignId: undefined,
      players: mode === 'bot-vs-bot' ? game.players : mode === 'human-vs-bot' ? [humans[0], game.players[1]] : humans });
    fetch.mockResolvedValueOnce(reply({ ...partial, turns: [{ ...partial.turns[0], source }, gap] }));
    expect(await load()).toMatchObject({ kind: 'turns' });
    expect(fetch.mock.calls[1][0]).toBe('/api/analytics/v1/duels/' + gameId);
    if (status === 'interrupted') {
      expect(render()).toContain('Partie interrompue');
      expect(render()).not.toContain('Victoire');
    }
    if (reason === 'forfeit') expect(render()).toContain('Abandon');
  });

  it('ne lit aucun journal en cours de partie et ignore les pseudos résiduels', async () => {
    const { fetch, load, render } = setup({ ...online, status: 'in-progress', result: null, reason: null });
    expect(await load()).toMatchObject({ kind: 'missing' });
    expect(fetch).toHaveBeenCalledOnce();
    const html = render(new Map([['B', 'Lune']]));
    expect(html).toContain('Partie en cours');
    expect(html).not.toMatch(/Lune|PV bruts|Comparaison/);
  });

  it('garde le résumé seul sans archive ou sans tour et distingue un serveur ancien', async () => {
    for (const count of [2, 0]) {
      const { fetch, load, render } = setup({ ...game, turnCount: count, status: 'interrupted', reason: 'removed', result: null });
      fetch.mockResolvedValueOnce(reply({ ...fixture.data, turnCount: count,
        quality: { ...partial.quality, observedTurns: 0 },
        turns: count ? [{ ...gap, turnNumber: 1 }, gap] : [] }));
      expect(await load()).toMatchObject({ kind: 'turns', data: { totals: [{ elitePlacements: null }, { matches: null }] } });
      expect(render()).toContain(count ? 'Aucune mesure par tour' : 'Aucun tour enregistré');
      expect(render()).not.toMatch(/<svg|Comparaison|Victoire/);
    }
    const { fetch, load, render } = setup(online);
    fetch.mockResolvedValueOnce(missing());
    await load();
    expect(render()).toContain('Le serveur actuel ne fournit pas le détail par tour');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('distingue la présence d’une attaque et celle de mesures utilisables', async () => {
    const { fetch, load, render } = setup(online);
    fetch.mockResolvedValueOnce(reply({ ...partial, quality: { ...partial.quality, observedTurns: 0 },
      turns: [{ ...gap, turnNumber: 1, source: 'archive', attackObserved: true }, gap] }));
    await load();
    expect(render()).toContain('Une attaque de fin de tour a été observée sur 1 tour.');
    expect(render()).not.toContain('Comparaison');
  });

  it('isole les points sans relier une lacune et conserve les vrais zéros', async () => {
    const { fetch, load, render } = setup({ ...online, turnCount: 3 });
    const point = { ...turns[1].seats[1], healthBefore: null, healthLost: null };
    fetch.mockResolvedValueOnce(reply({ ...partial, turnCount: 3, quality: { ...partial.quality, observedTurns: 2 },
      turns: [partial.turns[0], gap, { turnNumber: 3, source: 'archive', attackObserved: false,
        seats: [unknown[0], point] }] }));
    expect(await load()).toMatchObject({ kind: 'turns', data: {
      leadChange: undefined, totals: [{ matches: 2 }, { matches: 0 }], coverage: [{ matches: 1 }, { healthLost: 1 }],
    } });
    const html = render();
    expect(html.match(/stroke-width="2.5"/g)).toHaveLength(2);
    expect(html).toContain('cy="148"');
    expect(html).not.toContain('passe devant');
  });

  it('lit un ancien bilan sans déduire le maximum de matchs de la profondeur ou du total', async () => {
    const { fetch, load, render } = setup();
    fetch.mockResolvedValueOnce(Response.json(fixture));
    expect(await load()).toMatchObject({ kind: 'turns', data: {
      peak: { seat: 1, turn: 2, loss: 7 }, leadChange: { seat: 0, turn: 2 }, firstLoss: [1, 1],
      totals: [{ backlineDamage: 11, healthLost: 5, maxCascadeDepth: 2, bonusMoves: 2 }, { healthLost: 10, recruited: 5 }],
    } });
    expect(fetch.mock.calls[1][0]).toBe('/api/analytics/v1/duels/bot-demo');
    const body = render();
    for (const text of ['heuristic-v4 perd 7 PV', 'heuristic-v5 passe devant', 'Partie entière', 'Tour 2', 'IP atteints',
      'Matchs', 'Suppressions de pions', 'Pions recrutés', 'Officiers mobilisés', 'Généraux mobilisés', 'Compétences du Commander activées',
      'Compétences de pion d’élite activées', '1 min 03 s', 'game-calendar']) expect(body).toContain(text);
    expect(body).not.toMatch(/Alignements|Pions posés|IP gagnés|Premières pertes de PV|[AB] · heuristic/);
    expect(body).toContain('IP atteints</th><td>—</td><td>—</td>');
    expect(body).toContain('Maximum de matchs en une action</th><td>—</td><td>—</td>');
    expect(body).not.toMatch(/Retraits|Plus longue cascade/);
    expect(body.match(/<strong>Tour 2<\/strong>/g)).toHaveLength(1);
    expect(body.match(/class="first-loss"/g)).toHaveLength(2);
    expect(body.replace(/datetime="[^"]*"/gi, '')).not.toMatch(/\d{2}:\d{2}:\d{2}/);
  });

  it('conserve le maximum de matchs par joueur sur les tours, y compris les cascades à une étape', async () => {
    const { fetch, load, render } = setup();
    fetch.mockResolvedValueOnce(reply({ ...fixture.data, turns: [
      { ...turns[0], seats: [
        { ...turns[0].seats[0], matches: 8, maxCascadeDepth: 1, maxMatchesInCascade: 5, removals: 1 },
        { ...turns[0].seats[1], maxMatchesInCascade: 0 },
      ] },
      { ...turns[1], seats: [
        { ...turns[1].seats[0], matches: 6, maxCascadeDepth: 2, maxMatchesInCascade: 3 },
        { ...turns[1].seats[1], maxMatchesInCascade: 0 },
      ] },
    ] }));
    expect(await load()).toMatchObject({ kind: 'turns', data: {
      turns: [{ seats: [{ maxMatchesInCascade: 5 }, { maxMatchesInCascade: 0 }] },
        { seats: [{ maxMatchesInCascade: 3 }, { maxMatchesInCascade: 0 }] }],
      totals: [{ matches: 14, maxMatchesInCascade: 5 }, { matches: 0, maxMatchesInCascade: 0 }],
    } });
    const html = render();
    expect(html).toContain('Maximum de matchs en une action</th><td>5</td><td>0</td>');
    expect(html).toContain('mouvement automatique de la grille en début de tour');
    expect(html).toContain('Suppressions de pions</th><td>1</td><td>0</td>');
    expect(html).toContain('Pions recrutés</th><td>0</td><td>5</td>');
  });

  it('indique la couverture du maximum lorsque certains tours ne fournissent pas la mesure', async () => {
    const { fetch, load, render } = setup();
    fetch.mockResolvedValueOnce(reply({ ...fixture.data, turns: [
      { ...turns[0], seats: [{ ...turns[0].seats[0], maxMatchesInCascade: 2 }, turns[0].seats[1]] },
      { ...turns[1], seats: turns[1].seats.map(s => ({ ...s, maxMatchesInCascade: null })) },
    ] }));
    expect(await load()).toMatchObject({ kind: 'turns', data: {
      totals: [{ maxMatchesInCascade: 2 }, { maxMatchesInCascade: null }],
      coverage: [{ maxMatchesInCascade: 1 }, {}],
    } });
    expect(render()).toContain('Maximum de matchs en une action</th><td>2<small class="report-coverage">sur 1/2 tours</small></td><td>—</td>');
  });

  it('lit le dernier solde IP exact et ne compte que les poses d’élites', async () => {
    const { fetch, load, render } = setup();
    const last = { ...turns[1].seats[0], pawnPlacements: 2, commanderPlacements: 1, officerPlacements: 3, recruited: 2,
      skillActivations: 1, pawnSkillActivations: 2, skillTriggers: 3, matches: 4, maxCascadeDepth: 2,
      spGained: 1, spSpent: 4, ipGained: 3, ipSpent: 0, ipReached: 15, bonusMoves: 1 };
    fetch.mockResolvedValueOnce(reply({ ...fixture.data, turns: [
      { turnNumber: 1, seats: turns[0].seats.map(s => ({ ...s, ipReached: 12 })) },
      { turnNumber: 2, seats: [last, { ...turns[1].seats[1], ipReached: 0 }] },
    ] }));
    expect(await load()).toMatchObject({ kind: 'turns', data: {
      turns: [{ seats: [{ ipReached: 12, elitePlacements: 0 }, { ipReached: 12 }] },
        { seats: [{ ipReached: 15, elitePlacements: 4 }, { ipReached: 0 }] }],
      totals: [{ ipReached: 15, elitePlacements: 4, maxCascadeDepth: 2 }, { ipReached: 0, elitePlacements: 1 }],
    } });
    expect(render()).toContain('IP atteints</th><td>15</td><td>0</td>');
    expect(render()).toContain('Pions d’élite mobilisés</th><td>4</td><td>1</td>');
  });

  it('ne reprend pas le solde d’un tour antérieur et ne complète pas une somme d’élites inconnue', async () => {
    const { fetch, load, render } = setup();
    fetch.mockResolvedValueOnce(reply({ ...fixture.data, quality: { ...fixture.data.quality, complete: false }, turns: [
      { turnNumber: 1, seats: turns[0].seats.map(s => ({ ...s, ipReached: 12, officerPlacements: 2 })) },
      { turnNumber: 2, seats: [{ ...turns[1].seats[0], ipReached: null, officerPlacements: null }, turns[1].seats[1]] },
    ] }));
    expect(await load()).toMatchObject({ kind: 'turns', data: {
      totals: [{ ipReached: null, elitePlacements: null }, { ipReached: null, elitePlacements: 3 }],
    } });
    expect(render()).toContain('IP atteints</th><td>—</td><td>—</td>');
    expect(render()).toContain('Pions d’élite mobilisés</th><td>—</td><td>3</td>');
  });

  it('distingue deux bots identiques et masque les identifiants de joueurs jusque dans les détails', async () => {
    const { fetch, load, render } = setup();
    const players = game.players.map((p, index) => ({ ...p, botId: 'heuristic-v4', playerId: 'private-' + index }));
    fetch.mockReset().mockResolvedValueOnce(reply({ ...game, players,
      result: { outcome: 'win', winnerId: 'private-0', loserId: 'private-1' } })).mockResolvedValueOnce(Response.json(fixture));
    await load();
    const body = render();
    expect(body).not.toContain('private-');
    expect(body).toContain('Victoire de heuristic-v4 · Joueur 1');
    expect(body).toContain('heuristic-v4 · Joueur 2 perd 7 PV');
  });

  it('ne comble pas un tour manquant et ne compare pas des PV à travers une lacune', async () => {
    const { fetch, load, render } = setup();
    const seats = turns[0].seats.map(seat => Object.fromEntries(Object.keys(seat).map(key => [key, key === 'seat' ? seat.seat : null])));
    fetch.mockResolvedValueOnce(reply({ ...fixture.data, turns: [{ turnNumber: 1, seats }, turns[1]],
      quality: { complete: false, observedTurns: 1, sequenceGaps: 1, unreconciled: 0 } }));
    expect(await load()).toMatchObject({ kind: 'turns', data: { leadChange: undefined } });
    expect(render()).toContain('Bilan partiel');
    expect(render()).not.toContain('passe devant');
  });

  it('refuse les journaux incohérents et ne bascule pas sur les agrégats en cas de refus ou d’absence de données', async () => {
    for (const response of [reply({ ...fixture.data, gameId: 'other' }), reply({ ...fixture.data, campaignId: 'other' }),
      reply({ ...fixture.data, turns: [...turns].reverse() }), reply({ ...fixture.data, turnCount: 3 }),
      reply({ ...fixture.data, turns: [{ ...turns[0], seats: [...turns[0].seats].reverse() }, turns[1]] }),
      missing('DUEL_UNAVAILABLE'), new Response(null, { status: 403 })]) {
      const { fetch, load, render } = setup();
      fetch.mockResolvedValueOnce(response);
      expect(await load()).toMatchObject({ kind: 'missing' });
      expect(render()).toContain('Victoire de heuristic-v5');
      expect(fetch).toHaveBeenCalledTimes(2);
    }
  });

  it('montre uniquement les chiffres des deux bots réunis avec une partie unique et une seule version', async () => {
    const { fetch, load, render } = setup();
    fetch.mockResolvedValueOnce(missing()).mockResolvedValueOnce(reply(page))
      .mockResolvedValueOnce(reply({ items: [version], historyOnlyGames: 0 })).mockResolvedValueOnce(reply(combined));
    expect(await load()).toMatchObject({ kind: 'combined' });
    const body = render();
    expect(body).toContain('Deux bots réunis');
    expect(body).not.toMatch(/IP atteints|IP gagnés/);
    expect(body).toContain('utilisé sur 1 des 3 tours éligibles');
    expect(body).not.toContain('Évolution des PV');
    for (const [url, options] of fetch.mock.calls.slice(2)) {
      expect(options?.method ?? 'GET').toBe('GET');
      expect(String(url)).toContain('campaignId=campaign-demo');
    }
  });

  it('refuse le repli pour une série, une autre partie, plusieurs versions ou un autre périmètre', async () => {
    for (const [history, versions, report] of [
      [{ ...page, total: 2 }], [{ ...page, items: [{ ...game, gameId: 'other' }] }], [page, [version, version]],
      [page, [version], { ...sample, campaignId, period: combined.period }], [page, [version], { ...combined, campaignId: 'other' }],
    ]) {
      const { fetch, load } = setup();
      fetch.mockResolvedValueOnce(missing()).mockResolvedValueOnce(reply(history))
        .mockResolvedValueOnce(reply({ items: versions, historyOnlyGames: 0 })).mockResolvedValueOnce(reply(report));
      expect(await load()).toMatchObject({ kind: 'missing' });
      expect(fetch).toHaveBeenCalledTimes(!versions ? 3 : !report ? 4 : 5);
    }
  });
});
