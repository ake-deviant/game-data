import { z } from 'zod';

const utc = z.iso.datetime().regex(/T\d\d:\d\d:\d\d(?:\.\d{3})?Z$/);
const identifier = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/);
const count = z.int().nonnegative();
export const gameId = identifier.refine(id => id !== '.' && id !== '..');
const stat = count.nullable();
const seat = z.strictObject({
  seat: z.literal([0, 1]), healthBefore: stat, healthAfter: stat, healthLost: stat, backlineDamage: stat,
  pawnPlacements: stat, commanderPlacements: stat, officerPlacements: stat, removals: stat, recruited: stat,
  skillActivations: stat, pawnSkillActivations: stat, skillTriggers: stat, matches: stat, maxCascadeDepth: stat,
  maxMatchesInCascade: stat.optional(),
  bonusMoves: stat, spGained: stat, spSpent: stat, ipGained: stat, ipSpent: stat, ipReached: stat.optional(),
});
export const duel = z.strictObject({
  gameId, campaignId: identifier.nullable(), turnCount: count.max(10_000),
  quality: z.strictObject({ complete: z.boolean(), observedTurns: count, sequenceGaps: count, unreconciled: count }),
  turns: z.array(z.strictObject({
    turnNumber: count.min(1).max(10_000), seats: z.tuple([seat, seat]),
    source: z.enum(['engine', 'replay', 'archive', 'mixed', 'none']).optional(),
    attackObserved: z.boolean().optional(),
  })).max(10_000),
});
const period = z.strictObject({ fromInclusive: utc, toExclusive: utc });
const version = z.strictObject({ rulesetVersion: identifier, catalogVersion: identifier });
const windowAllowed = ({ fromInclusive, toExclusive }: z.infer<typeof period>) => {
  const duration = Date.parse(toExclusive) - Date.parse(fromInclusive);
  return duration > 0 && duration <= 31 * 86400000;
};
const balance = z.strictObject({ winsA: count, winsB: count, draws: count, interruptions: count });
const report = z.strictObject({
  schemaVersion: z.literal('1.0.0'),
  metricVersion: z.literal('decisive-win-rate-v1'),
  synthetic: z.boolean(),
  generatedAt: utc,
  period,
  mode: z.literal('online'),
  population: z.literal('human-vs-human'),
  ...version.shape,
  includedEndReasons: z.tuple([z.literal('combat')]),
  seatScope: z.literal('both'),
  items: z.array(z.strictObject({
    commanderA: identifier, commanderB: identifier, completedGames: count,
    winsA: count, winsB: count, draws: count, decisiveGames: count,
  })),
});

const measurement = z.number().nonnegative().nullable();
const outcome = { winsA: count, winsB: count, draws: count };
const metadata = {
  schemaVersion: z.literal('1.0.0'), generatedAt: utc, period, synthetic: z.boolean(),
};
const insights = z.strictObject({
  ...metadata, ...version.shape, metricVersion: z.literal('insights-v1'),
  campaignId: identifier.nullable(), population: z.enum(['human-vs-human', 'bot-vs-bot']),
  completedGames: count,
  pace: z.strictObject({
    durationKnown: count, meanMinutes: measurement, medianMinutes: measurement, p90Minutes: measurement,
    below15: count, from15To50: count, above50: count, activeKnown: count, meanActiveMinutes: measurement,
    commonTurns: count, meanWindowMs: measurement, timedSeatTurns: count, expiredWithAction: count,
    expiredWithoutAction: count, spClosuresChecked: count, spMismatches: count, spDuplicateGrants: count,
  }),
  balance: z.strictObject({
    matchups: z.array(z.strictObject({
      commanderA: identifier, commanderB: identifier, seatA: z.literal([1, 2]),
      grid: identifier.nullable(), levelA: count.nullable(), levelB: count.nullable(),
      completedGames: count, ...outcome,
    })),
    recruitment: z.array(z.strictObject({
      option: identifier, eligibleSeatTurns: count, accessibleSeatTurns: count, usedEligibleSeatTurns: count,
    })),
    resources: z.array(z.strictObject({
      resource: identifier, cause: identifier, gained: z.number().nonnegative(),
      spent: z.number().nonnegative(), changes: count,
    })),
  }),
  bots: z.strictObject({
    pairedGames: count, unpairedGames: count,
    items: z.array(z.strictObject({ botA: identifier, botB: identifier, pairs: count, ...outcome })),
  }).nullable(),
  quality: z.strictObject({
    withTurnFacts: count, withEngineFacts: count, withManifest: count, withExperience: count,
    absenceEpisodes: count, resumedEpisodes: count, meanBlockedMs: measurement, sequenceGaps: count,
    knownAbsenceGames: count, blockedSamples: count,
  }),
});

const learning = ['started', 'step', 'hint', 'resumed', 'completed', 'failed', 'exited'];
const viewing = ['started', 'progress', 'completed', 'exited', 'failed'];
const stages = {
  search: ['started', 'cancelled', 'matched', 'ready', 'failed'],
  tutorial: learning, puzzle: [...learning, 'partial'], replay: viewing, spectator: viewing,
  error: ['network', 'timeout', 'load', 'protocol', 'render', 'other'],
  availability: ['ready', 'blocked', 'unblocked'],
};
const clientVersion = z.string().regex(/^[A-Za-z0-9._+-]{1,32}$/);
const journeys = z.strictObject({
  ...metadata, metricVersion: z.literal('journeys-v1'), receivedEvents: count, incompleteAttempts: count,
  items: z.array(z.strictObject({
    clientVersion, kind: z.enum(Object.keys(stages) as (keyof typeof stages)[]), stage: identifier,
    contentId: identifier.max(64).nullable(), contentVersion: clientVersion.nullable(),
    events: count, attempts: count, meanElapsedMs: measurement,
  }).refine(row => stages[row.kind].includes(row.stage))),
});

const scope = period.extend({ campaignId: identifier.optional() });
export const analyticsRoutes = {
  versions: {
    query: scope.refine(windowAllowed),
    response: z.object({ items: z.array(version), historyOnlyGames: count }),
  },
  insights: { query: scope.extend(version.shape).refine(windowAllowed), response: insights },
  journeys: { query: period.refine(windowAllowed), response: journeys },
  confrontations: {
    query: period.extend(version.shape).refine(windowAllowed),
    response: z.object({
      report,
      quality: z.object({
        completeGames: count, incompleteGames: count, historyOnlyGames: count, mismatchedGames: count,
        forfeits: count, disconnects: count, interruptions: count, mirrors: count,
        duplicates: count, dropped: count, pending: count,
      }),
      reconciliation: z.object({ facts: balance, gameResults: balance }),
    }),
  },
};

export const analyticsPrefix = '/api/analytics/v1/';
export const successResponse = z.object({ success: z.literal(true), data: z.unknown() });
