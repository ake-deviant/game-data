import type { RecordedGame, RecordedParticipant } from '@game-data/application';

// Les anciens historiques peuvent contenir un libellé technique à la place du nom.
export function displayText(text: string, fallback: string) {
  return /(?:^|[^\p{L}])(?:si[èe]ge|seat)s?(?!\p{L})/iu.test(text.normalize()) ? fallback : text;
}

export const botLabel = (id: string) => displayText(id, 'Bot').replace(/^heuristic-v(\d+)$/, 'IA v$1');

function commanderLabel(player: RecordedParticipant) {
  return displayText(player.commanderName ?? '', '') || displayText(player.commanderId, 'Commandant inconnu');
}

export function readingLabel(game: RecordedGame, player: RecordedParticipant, includeCommander = false) {
  const name = player.botId ? botLabel(player.botId) : 'Joueur';
  const other = game.players.find(p => p.playerId !== player.playerId);
  let label = name;
  if (other && name === (other.botId ? botLabel(other.botId) : 'Joueur')) {
    if (game.campaignId && (player.playerId === 'A' || player.playerId === 'B')) {
      label = player.playerId + ' · ' + name;
    } else if (commanderLabel(player) === commanderLabel(other)) {
      const number = game.players[0].playerId === player.playerId ? 'Joueur 1' : 'Joueur 2';
      label = player.botId ? name + ' · ' + number : number;
    } else {
      includeCommander = true;
    }
  }
  return includeCommander ? label + ' · ' + commanderLabel(player) : label;
}
