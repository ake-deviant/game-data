import { z } from 'zod';
import type { GameStatsReader, GameStatsFilters, GameStatsPage, RecordedGame, BotComparisonResult, BotMatchup } from '@game-data/application';
import { gameStatsRequest } from './gameStatsRequest';

const participantSchema = z.object({
  playerId: z.string(),
  commanderId: z.string(),
  commanderName: z.string().nullable(),
  controller: z.enum(['human', 'bot', 'unknown']),
  botId: z.string().nullable(),
  healthPoints: z.number(),
  rawHealthPoints: z.number().nullable(),
});

const recordedGameSchema = z.object({
  gameId: z.string(),
  campaignId: z.string().nullish().transform(id => id ?? undefined),
  mode: z.enum(['local', 'online', 'human-vs-bot', 'bot-vs-bot', 'tutorial', 'restored', 'unknown']),
  status: z.enum(['in-progress', 'finished', 'interrupted']),
  reason: z.enum(['combat', 'forfeit', 'disconnect', 'removed']).nullable(),
  startedAt: z.string(),
  updatedAt: z.string(),
  endedAt: z.string().nullable(),
  durationMinutes: z.number().nullable(),
  turnCount: z.number().int(),
  players: z.tuple([participantSchema, participantSchema]),
  result: z.union([
    z.object({ outcome: z.literal('win'), winnerId: z.string(), loserId: z.string() }),
    z.object({ outcome: z.literal('draw') }),
  ]).nullable(),
});

const pageSchema = z.object({
  items: z.array(recordedGameSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalPages: z.number().int().nonnegative(),
});

const botStatsSchema = z.object({
  botId: z.string(),
  commanderId: z.string().optional(),
  wins: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
  winRatePercent: z.number().nullable(),
  decisiveWinRatePercent: z.number().nullable(),
});

const comparisonSchema = z.object({
  mode: z.literal('bot-vs-bot'),
  totalGames: z.number().int().nonnegative(),
  finishedGames: z.number().int().nonnegative(),
  decidedGames: z.number().int().nonnegative(),
  inProgressGames: z.number().int().nonnegative(),
  interruptedGames: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  bots: z.tuple([botStatsSchema, botStatsSchema]),
});

function query(filters: GameStatsFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return params.toString();
}

export class HttpGameStatsReader implements GameStatsReader {
  public listGames(filters: GameStatsFilters): Promise<GameStatsPage> {
    return gameStatsRequest('?' + query(filters), pageSchema);
  }

  public getGame(gameId: string): Promise<RecordedGame> {
    return gameStatsRequest('/' + encodeURIComponent(gameId), recordedGameSchema);
  }

  public compareBots(matchup: BotMatchup): Promise<BotComparisonResult> {
    return gameStatsRequest('/bots/compare?' + query(matchup), comparisonSchema);
  }
}
