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

type Matchup = Omit<GameInsights['balance']['matchups'][number], 'seatA' | 'grid'>;

interface CampaignDuel {
  readonly players: readonly { playerId: string; commanderId: string; botId: string | null }[];
  readonly result: { outcome: 'win'; winnerId: string; loserId: string } | { outcome: 'draw' } | null;
}

// En miroir, les compteurs par commandant ne permettent pas d'identifier le bot vainqueur.
function mirrorResults(row: Matchup, games: readonly CampaignDuel[]) {
  const duels = games.filter(game => game.players.every(p => p.commanderId === row.commanderA));
  // L'historique ne précise pas les niveaux. Une sous-série ne peut pas être isolée.
  if (!duels.length || duels.length !== row.completedGames) return;
  const results = new Map<string, { botA: string; botB: string; winsA: number; winsB: number; draws: number }>();
  let draws = 0;
  for (const { players, result } of duels) {
    const botA = players.find(p => p.playerId === 'A')?.botId;
    const botB = players.find(p => p.playerId === 'B')?.botId;
    if (!botA || !botB || !result) return;
    const key = JSON.stringify([botA, botB]);
    const counts = results.get(key) ?? { botA, botB, winsA: 0, winsB: 0, draws: 0 };
    if (result.outcome === 'draw') {
      counts.draws++;
      draws++;
    } else if (result.winnerId === 'A' && result.loserId === 'B') counts.winsA++;
    else if (result.winnerId === 'B' && result.loserId === 'A') counts.winsB++;
    else return;
    results.set(key, counts);
  }
  if (draws !== row.draws) return;
  return Array.from(results.values(), ({ botA, botB, ...counts }) => ({
    ...row, ...counts, participants: { botA, botB }, completedGames: counts.winsA + counts.winsB + counts.draws,
  }));
}

export function analyseGameInsights(data: GameInsights, games: readonly CampaignDuel[] = []) {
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

  const grouped = new Map<string, Matchup>();
  const seen = new Set<string>();
  for (const { seatA, grid, ...row } of balance.matchups) {
    const { commanderA, commanderB, levelA, levelB } = row;
    const key = JSON.stringify([commanderA, commanderB, levelA, levelB]);
    const source = JSON.stringify([key, grid, seatA]);
    check(!seen.has(source) && (commanderA < commanderB || (bots !== null && commanderA === commanderB)));
    check(row.winsA + row.winsB + row.draws === row.completedGames);
    seen.add(source);
    // Additionner les effectifs avant de calculer les taux.
    const previous = grouped.get(key);
    grouped.set(key, previous ? {
      ...row,
      completedGames: previous.completedGames + row.completedGames,
      winsA: previous.winsA + row.winsA,
      winsB: previous.winsB + row.winsB,
      draws: previous.draws + row.draws,
    } : row);
  }
  const matchups = [...grouped.values()].flatMap(row => {
    const mirror = row.commanderA === row.commanderB;
    const results = mirror ? mirrorResults(row, games) : undefined;
    const totals = results ?? [{ ...row, participants: undefined }];
    return totals.map(item => {
      const stats = rates(item, item.completedGames);
      if (mirror && !results && stats.decisions > 0) {
        return { ...item, decisions: stats.decisions, winsA: null, winsB: null,
          decisiveA: null, decisiveB: null, globalA: null, globalB: null };
      }
      return { ...item, ...stats };
    });
  });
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
