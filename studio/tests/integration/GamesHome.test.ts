import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RecordedGame, RecordedParticipant } from '@game-data/application';
import { gameStatsComposition } from '../../apps/web-react/src/composition/gameStatsComposition';
import { GameStatsView } from '../../apps/web-react/src/ui/GameStatsView';

const player: RecordedParticipant = {
  playerId: 'A', botId: 'heuristic-v4', commanderId: 'Safari', commanderName: null,
  controller: 'bot', healthPoints: 0, rawHealthPoints: 0,
};
const date = '2026-12-01T12:00:00Z';
const duel: RecordedGame = {
  gameId: 'duel', campaignId: 'serie', mode: 'bot-vs-bot', status: 'finished', reason: 'combat',
  startedAt: date, endedAt: date, updatedAt: date, durationMinutes: 1, turnCount: 19,
  players: [player, { ...player, playerId: 'B', botId: 'heuristic-v5', healthPoints: 38 }],
  result: { outcome: 'win', winnerId: 'B', loserId: 'A' },
};

function render(games: RecordedGame[], latest?: RecordedGame) {
  const composition = gameStatsComposition();
  composition.statsPresenter.gamesLoaded(games, { page: 1, pageSize: 50, total: games.length, totalPages: 1 }, {});
  vi.spyOn(composition.historyController, 'getViewModel').mockReturnValue({ campaigns: [], loading: false, latest });
  return renderToStaticMarkup(createElement(GameStatsView, { ...composition, onCampaign: vi.fn() }));
}

describe('Accueil des parties', () => {
  it('isole la dernière partie de bots et garde quatre autres parties récentes', () => {
    const records = Array.from({ length: 6 }, (_, index) => ({
      ...duel, gameId: String(index), turnCount: index + 1,
    }));
    const html = render([records[0], duel, ...records.slice(1)], duel);
    expect(html.match(/<article/g)).toHaveLength(5);
    expect(html.match(/19 tours/g)).toHaveLength(1);
    expect(html).toContain('4 tours');
    expect(html).not.toContain('5 tours');
    expect(html).not.toMatch(/siège/i);
    expect(html).toContain('Voir tout l’historique');
    expect(html).toContain('Analyser la campagne');
    expect(html.match(/aria-label="Voir le duel du/g)).toHaveLength(5);
  });

  it('place le trophée à droite dans le duel et à gauche dans la revanche', () => {
    const [main, rematch] = render([duel, { ...duel, gameId: 'retour', players: [duel.players[1], player] }], duel)
      .split('<article').slice(1);
    for (const html of [main, rematch]) {
      expect(html.match(/Vainqueur/g)).toHaveLength(1);
      expect(html).toMatch(/data-winner="true"><div><div class="face-name"><strong>IA v5<\/strong>.*<svg.*Vainqueur/);
    }
    expect(main.indexOf('Vainqueur')).toBeGreaterThan(main.indexOf('>contre<'));
    expect(rematch.indexOf('Vainqueur')).toBeLessThan(rematch.indexOf('>contre<'));
  });

  it.each([
    ['finished', { outcome: 'draw' }, 'Match nul'],
    ['finished', null, 'Résultat indisponible'],
    ['interrupted', null, 'Interrompue'],
    ['in-progress', null, 'En cours'],
  ] as const)('affiche le statut %s sans créer de vainqueur pour %s', (status, result, label) => {
    const game = { ...duel, status, result };
    const html = render([game], game);
    expect(html).toContain(label);
    expect(html).not.toContain('Vainqueur');
  });

  it('distingue deux IA identiques, y compris si leur ordre est inversé', () => {
    const game: RecordedGame = { ...duel, players: [{ ...duel.players[1], botId: player.botId }, player] };
    expect(render([game], game)).toMatch(/B · IA v4.*Vainqueur.*A · IA v4/);
    const outside = { ...game, campaignId: undefined };
    expect(render([outside], outside)).toMatch(/J1 · IA v4.*Vainqueur.*J2 · IA v4/);
  });

  it('présente aussi une partie sans bot et un historique vide', () => {
    const human = { ...player, controller: 'human' as const, botId: null };
    const html = render([{ ...duel, mode: 'online', campaignId: undefined, players: [human, { ...human, playerId: 'B' }] }]);
    expect(html).toContain('Dernière partie</h2>');
    expect(html).toContain('Humains en ligne');
    expect(html).not.toContain('Analyser la campagne');
    expect(html.match(/<article/g)).toHaveLength(1);
    expect(render([])).toContain('Aucune partie enregistrée');
  });
});
