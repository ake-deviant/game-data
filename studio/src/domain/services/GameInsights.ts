import { percentage } from './Confrontations.ts';

interface Outcome {
  readonly winsA: number;
  readonly winsB: number;
  readonly draws: number;
}

export interface GameInsights {
  readonly population: 'human-vs-human' | 'bot-vs-bot';
  readonly completedGames: number;
  readonly pace: {
    readonly durationKnown: number;
    readonly meanMinutes: number | null;
    readonly medianMinutes: number | null;
    readonly p90Minutes: number | null;
    readonly below15: number;
    readonly from15To50: number;
    readonly above50: number;
    readonly activeKnown: number;
    readonly meanActiveMinutes: number | null;
    readonly commonTurns: number;
    readonly meanWindowMs: number | null;
    readonly timedSeatTurns: number;
    readonly expiredWithAction: number;
    readonly expiredWithoutAction: number;
    readonly spClosuresChecked: number;
    readonly spMismatches: number;
    readonly spDuplicateGrants: number;
  };
  readonly balance: {
    readonly matchups: readonly (Outcome & {
      readonly commanderA: string;
      readonly commanderB: string;
      readonly seatA: 1 | 2;
      readonly levelA: number | null;
      readonly levelB: number | null;
      readonly grid: string | null;
      readonly completedGames: number;
    })[];
    readonly recruitment: readonly {
      readonly option: string;
      readonly eligibleSeatTurns: number;
      readonly accessibleSeatTurns: number;
      readonly usedEligibleSeatTurns: number;
    }[];
    readonly resources: readonly {
      readonly resource: string;
      readonly cause: string;
      readonly gained: number;
      readonly spent: number;
      readonly changes: number;
    }[];
  };
  readonly bots: null | {
    readonly pairedGames: number;
    readonly unpairedGames: number;
    readonly items: readonly (Outcome & {
      readonly botA: string;
      readonly botB: string;
      readonly pairs: number;
    })[];
  };
  readonly quality: {
    readonly withTurnFacts: number;
    readonly withEngineFacts: number;
    readonly withManifest: number;
    readonly withExperience: number;
    readonly absenceEpisodes: number;
    readonly resumedEpisodes: number;
    readonly meanBlockedMs: number | null;
    readonly sequenceGaps: number;
    readonly knownAbsenceGames: number;
    readonly blockedSamples: number;
  };
}

function check(condition: boolean) {
  if (!condition) throw new Error('Effectifs ou mesures incohérents dans le bilan.');
}

function rates(row: Outcome, total: number) {
  const decisions = row.winsA + row.winsB;
  check(decisions + row.draws === total);
  return {
    decisions,
    decisiveA: percentage(row.winsA, decisions), decisiveB: percentage(row.winsB, decisions),
    globalA: percentage(row.winsA, total), globalB: percentage(row.winsB, total),
  };
}

export function analyseGameInsights(data: GameInsights) {
  const { population, completedGames, pace: p, balance, bots, quality: q } = data;
  check((population === 'bot-vs-bot') === (bots !== null));
  check(p.durationKnown === p.below15 + p.from15To50 + p.above50 && p.durationKnown <= completedGames);
  check(p.activeKnown <= p.durationKnown);
  check([p.meanMinutes, p.medianMinutes, p.p90Minutes].every(v => (v === null) === (p.durationKnown === 0)));
  check((p.meanActiveMinutes === null) === (p.activeKnown === 0));
  check((p.meanWindowMs === null) === (p.commonTurns === 0));
  const expired = p.expiredWithAction + p.expiredWithoutAction;
  check(expired <= p.timedSeatTurns);
  check(p.spMismatches <= p.spClosuresChecked && p.spDuplicateGrants <= p.spClosuresChecked);
  check(q.resumedEpisodes <= q.absenceEpisodes && (q.meanBlockedMs === null) === (q.blockedSamples === 0));
  check([q.withTurnFacts, q.withEngineFacts, q.withManifest, q.withExperience, q.knownAbsenceGames]
    .every(count => count <= completedGames));

  type Matchup = Omit<GameInsights['balance']['matchups'][number], 'seatA'>;
  const grouped = new Map<string, Matchup>();
  const seen = new Set<string>();
  for (const { seatA, ...row } of balance.matchups) {
    const { commanderA, commanderB, grid, levelA, levelB } = row;
    const key = JSON.stringify([commanderA, commanderB, levelA, levelB, grid]);
    const source = key + seatA;
    check(!seen.has(source) && (commanderA < commanderB || (bots !== null && commanderA === commanderB)));
    check(row.winsA + row.winsB + row.draws === row.completedGames);
    seen.add(source);
    // Les victoires suivent les commandants. Additionner les effectifs avant de calculer les taux.
    const previous = grouped.get(key);
    grouped.set(key, previous ? {
      ...row,
      completedGames: previous.completedGames + row.completedGames,
      winsA: previous.winsA + row.winsA,
      winsB: previous.winsB + row.winsB,
      draws: previous.draws + row.draws,
    } : row);
  }
  const matchups = Array.from(grouped.values(), row => ({ ...row, ...rates(row, row.completedGames) }));
  check(matchups.reduce((total, row) => total + row.completedGames, 0) === completedGames);
  const recruitment = balance.recruitment.map(row => {
    check(row.usedEligibleSeatTurns <= row.eligibleSeatTurns);
    return { ...row, adoption: percentage(row.usedEligibleSeatTurns, row.eligibleSeatTurns) };
  });
  if (bots) {
    check(bots.pairedGames + bots.unpairedGames === completedGames);
    check(bots.items.reduce((total, row) => total + 2 * row.pairs, 0) === bots.pairedGames);
  }
  return {
    matchups, recruitment,
    coverage: {
      turns: percentage(q.withTurnFacts, completedGames), engine: percentage(q.withEngineFacts, completedGames),
      manifest: percentage(q.withManifest, completedGames), experience: percentage(q.withExperience, completedGames),
      absences: percentage(q.knownAbsenceGames, completedGames),
    },
    pairs: bots?.items.map(row => ({ ...row, ...rates(row, 2 * row.pairs) })),
    inRange: percentage(p.from15To50, p.durationKnown),
    expired, expiryRate: percentage(expired, p.timedSeatTurns),
    returnRate: percentage(q.resumedEpisodes, q.absenceEpisodes),
  };
}
