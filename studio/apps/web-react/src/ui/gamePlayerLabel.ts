import type { RecordedGame, RecordedParticipant } from '@game-data/application';

export function gamePlayerLabel(game: RecordedGame, player: RecordedParticipant): string {
  if (!player.botId) return player.playerId;
  if (game.campaignId) return `${player.playerId} · ${player.botId}`;
  if (game.players[0].botId === game.players[1].botId) {
    return `J${game.players[0].playerId === player.playerId ? 1 : 2} · ${player.botId}`;
  }
  return player.botId;
}
