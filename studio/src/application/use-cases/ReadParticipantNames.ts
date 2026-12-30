import type { RecordedGame } from '../ports/GameStatsReader.ts';

export interface ParticipantNamesReader {
  read(gameIds: readonly string[], signal: AbortSignal): Promise<readonly {
    gameId: string; playerId: string; pseudo: string;
  }[]>;
}

// Une page renouvelée ne doit jamais hériter des pseudos d'une ancienne réponse.
export type ParticipantNames = ReadonlyMap<RecordedGame, ReadonlyMap<string, string>>;

export class ReadParticipantNames {
  private readonly reader: ParticipantNamesReader;

  public constructor(reader: ParticipantNamesReader) {
    this.reader = reader;
  }

  public async execute(games: readonly RecordedGame[], signal: AbortSignal): Promise<ParticipantNames> {
    const humanGames = games.filter(game => game.status !== 'in-progress' && game.players.some(player => player.controller === 'human'));
    const ids = [...new Set(humanGames.map(game => game.gameId))];
    if (!ids.length || signal.aborted) return new Map();
    try {
      const entries = await this.reader.read(ids, signal);
      if (signal.aborted) return new Map();
      const names = new Map<RecordedGame, Map<string, string>>();
      for (const game of humanGames) {
        if (game.players[0].playerId === game.players[1].playerId) continue;
        const found = new Map<string, string>();
        for (const player of game.players) {
          if (player.controller !== 'human') continue;
          const matches = entries.filter(row => row.gameId === game.gameId && row.playerId === player.playerId);
          if (matches.length === 1) found.set(player.playerId, matches[0].pseudo);
        }
        if (found.size) names.set(game, found);
      }
      return names;
    } catch {
      return new Map();
    }
  }
}
