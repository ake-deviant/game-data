import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RecordedGame, RecordedParticipant } from '@game-data/application';
import { gameStatsComposition } from '../../apps/web-react/src/composition/gameStatsComposition';
import { GameStatsView } from '../../apps/web-react/src/ui/GameStatsView';
import { gamesHomeLabels } from '../../apps/web-react/src/ui/gamesHomeLabels';

const player: RecordedParticipant = {
  playerId: 'A', botId: 'heuristic-v4', commanderId: 'Safari', commanderName: 'Safari',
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
  it('sépare le jour et l’heure locale à la minute sans tronquer la durée', () => {
    const startedAt = '2026-09-17T09:34:56Z';
    const local = new Date(startedAt);
    const time = local.toLocaleTimeString('fr-FR', { timeStyle: 'short' });
    const full = local.toLocaleDateString('fr-FR', { dateStyle: 'long' }) + ' à ' + time;
    const html = render([{ ...duel, startedAt, durationMinutes: 1.05 }]);
    expect(html).toContain('aria-label="Voir le duel du ' + full + '"');
    expect(html).toContain('class="game-clock" aria-hidden="true">' + time);
    expect(html).toContain('<strong>' + local.getDate() + '</strong>');
    expect(html).toContain('1 min 03 s');
    expect(html.replace(/dateTime="[^"]*"/gi, '')).not.toMatch(/\d{2}:\d{2}:\d{2}/);
  });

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
      expect(html).toMatch(/data-winner="true"><div><div class="face-name"><strong>heuristic-v5<\/strong>.*<svg.*Vainqueur/);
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

  it('distingue deux bots identiques par commandant puis par numéro, y compris après inversion', () => {
    const game: RecordedGame = { ...duel, players: [{ ...duel.players[1], botId: player.botId }, player] };
    expect(render([game], game)).toMatch(/heuristic-v4.*Vainqueur.*Joueur 1 · Safari.*heuristic-v4.*Joueur 2 · Safari/);
    const outside = { ...game, campaignId: undefined };
    expect(render([outside], outside)).toMatch(/Joueur 1 · Safari.*Joueur 2 · Safari/);
    const distinct: RecordedGame = { ...game, players: [game.players[0], { ...player, commanderName: 'Erwan' }] };
    const html = render([distinct], distinct);
    expect(html).toMatch(/heuristic-v4.*Safari.*heuristic-v4.*Erwan/);
    expect(html).not.toMatch(/Joueur|IA v|Level|[AB] · /);
  });

  it('filtre les identifiants jusque dans les champs de texte et le choix des campagnes', () => {
    const uuid = '11111111-2222-4333-8444-555555555555';
    const game = { ...duel, campaignId: 'test', players: [
      { ...player, botId: uuid, commanderName: 'test ' + uuid },
      { ...duel.players[1], playerId: uuid, commanderName: null, commanderId: '12' },
    ] as const };
    const composition = gameStatsComposition();
    composition.statsPresenter.gamesLoaded([game], { page: 1, pageSize: 50, total: 1, totalPages: 1 }, { campaignId: 'test' });
    vi.spyOn(composition.historyController, 'getViewModel').mockReturnValue({ campaigns: [game], loading: false, latest: game });
    const html = renderToStaticMarkup(createElement(GameStatsView, { ...composition, onCampaign: vi.fn() }));
    expect(html).toContain('Bot · Commandant inconnu contre heuristic-v5 · Commandant inconnu');
    expect(html.match(/<option[^>]*>[^<]+ · Bot · Commandant inconnu/)?.[0]).toMatch(/ à \d{2}:\d{2} · Bot/);
    for (const markup of [html, render([game], game)]) {
      expect(markup).not.toContain(uuid);
      expect(markup).not.toMatch(/>12<|IA v|Level|[AB] · /);
    }
  });

  it('utilise les pseudos privés lisibles et distingue les homonymes', () => {
    const human = { ...player, controller: 'human' as const, botId: null, playerId: 'private-id' };
    const game: RecordedGame = { ...duel, mode: 'online', players: [human, { ...human, playerId: 'other-id' }] };
    const names = new Map([['private-id', '  Élise '], ['other-id', 'élise']]);
    expect(gamesHomeLabels(game, names)).toEqual([
      { name: 'Élise', detail: 'Joueur 1 · Safari' }, { name: 'élise', detail: 'Joueur 2 · Safari' },
    ]);
    for (const value of [' ', '11111111-2222-4333-8444-555555555555', 'Player private-id', 'private-id',
      'other-id', 'A', 'B', 'bot-127', '0123456789abcdef01234567', 'Lune\n']) {
      names.set('private-id', value);
      expect(gamesHomeLabels(game, names)[0].name).toBe('Joueur 1');
    }
    expect(gamesHomeLabels(game)[1].name).toBe('Joueur 2');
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
