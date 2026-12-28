import { z } from 'zod';

const utc = z.iso.datetime().regex(/T\d\d:\d\d:\d\d(?:\.\d{3})?Z$/);
const identifier = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/);
const count = z.int().nonnegative();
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

export const analyticsRoutes = {
  versions: {
    query: period.refine(windowAllowed),
    response: z.object({ items: z.array(version), historyOnlyGames: count }),
  },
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
