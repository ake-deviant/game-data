import type { RecordedGame, RecordedParticipant } from '@game-data/application';

export function gamePlayerLabel(game: RecordedGame, player: RecordedParticipant): string {
  if (!player.botId) return player.playerId;
  if (game.campaignId) return `${player.playerId} · ${player.botId}`;
  if (game.players[0].botId === game.players[1].botId) {
    return `J${game.players[0].playerId === player.playerId ? 1 : 2} · ${player.botId}`;
  }
  return player.botId;
}

export function readingLabel(game: RecordedGame, player: RecordedParticipant) {
  if (!player.botId) return player.playerId;
  const label = (id: string) => id.replace(/^heuristic-v(\d+)$/, 'IA v$1');
  const short = label(player.botId);
  const other = game.players.find(p => p.playerId !== player.playerId);
  if (other && short === (other.botId ? label(other.botId) : other.playerId)) {
    const prefix = game.campaignId ? player.playerId : game.players[0] === player ? 'J1' : 'J2';
    return prefix + ' · ' + short;
  }
  return short;
}