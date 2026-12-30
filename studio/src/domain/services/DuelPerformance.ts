export const metrics = [
  'backlineDamage', 'healthLost', 'pawnPlacements', 'commanderPlacements', 'officerPlacements',
  'removals', 'recruited', 'skillActivations', 'pawnSkillActivations', 'skillTriggers', 'matches',
  'maxCascadeDepth', 'maxMatchesInCascade', 'bonusMoves', 'spGained', 'spSpent', 'ipGained', 'ipSpent',
] as const;
type RecordedMetric = typeof metrics[number];
export type DuelMetric = RecordedMetric | 'ipReached' | 'elitePlacements';
export type Seat = Readonly<Record<Exclude<RecordedMetric, 'maxMatchesInCascade'> | 'healthBefore' | 'healthAfter', number | null>> & {
  readonly seat: 0 | 1;
  readonly ipReached?: number | null;
  readonly maxMatchesInCascade?: number | null;
};
export interface DuelTurns {
  readonly gameId: string;
  readonly campaignId: string | null;
  readonly turnCount: number;
  readonly quality: {
    readonly complete: boolean;
    readonly observedTurns: number;
    readonly sequenceGaps: number;
    readonly unreconciled: number;
  };
  readonly turns: readonly {
    readonly turnNumber: number;
    readonly seats: readonly [Seat, Seat];
    readonly source?: 'engine' | 'replay' | 'archive' | 'mixed' | 'none';
    readonly attackObserved?: boolean;
  }[];
}

function turnMetrics(seat: Seat) {
  const { officerPlacements, commanderPlacements } = seat;
  const elitePlacements = officerPlacements === null || commanderPlacements === null
    ? null : officerPlacements + commanderPlacements;
  return { ...seat, ipReached: seat.ipReached ?? null, maxMatchesInCascade: seat.maxMatchesInCascade ?? null, elitePlacements };
}

export function analyseDuel(data: DuelTurns) {
  const { quality } = data;
  const turns = data.turns.map(turn => ({
    ...turn, seats: [turnMetrics(turn.seats[0]), turnMetrics(turn.seats[1])] as const,
  }));
  if (turns.length !== data.turnCount || quality.observedTurns > turns.length
    || quality.complete && (quality.observedTurns !== turns.length || quality.sequenceGaps || quality.unreconciled)) {
    throw new Error('Couverture des tours incohérente.');
  }
  let peak: { turn: number; seat: 0 | 1; loss: number } | undefined;
  let leadChange: { turn: number; seat: 0 | 1 } | undefined;
  let previousGap: number | null = null;
  const firstLoss: (number | undefined)[] = [];
  for (const [index, turn] of turns.entries()) {
    if (turn.turnNumber !== index + 1) throw new Error('Numérotation des tours incohérente.');
    if (turn.source === 'none' && (turn.attackObserved || turn.seats.some(s =>
      s.healthBefore !== null || s.healthAfter !== null || s.ipReached !== null || metrics.some(key => s[key] !== null)))) {
      throw new Error('Mesures présentes dans un tour sans source.');
    }
    const [a, b] = turn.seats;
    const gap = a.healthAfter !== null && b.healthAfter !== null ? a.healthAfter - b.healthAfter : null;
    if (previousGap !== null && gap !== null && previousGap * gap < 0) {
      leadChange = { turn: turn.turnNumber, seat: gap > 0 ? 0 : 1 };
    }
    previousGap = gap;
    for (const [seatIndex, seat] of turn.seats.entries()) {
      const { healthBefore, healthAfter, healthLost } = seat;
      if (seat.seat !== seatIndex || (healthBefore !== null && healthAfter !== null
        && healthLost !== Math.max(0, healthBefore - healthAfter))) throw new Error('Journal des PV incohérent.');
      if (healthLost !== null && healthLost > (peak?.loss ?? 0)) peak = { turn: turn.turnNumber, seat: seat.seat, loss: healthLost };
      if (healthLost) firstLoss[seatIndex] ??= turn.turnNumber;
    }
  }
  const coverage: Partial<Record<DuelMetric, number>>[] = [{}, {}];
  const totals = [0, 1].map(seat => {
    const entries = metrics.map(key => {
      const values = turns.map(t => t.seats[seat][key]).filter(v => v !== null);
      if (values.length > 0 && values.length < turns.length) coverage[seat][key] = values.length;
      if (quality.complete && key !== 'maxMatchesInCascade' && values.length !== turns.length) {
        throw new Error('Mesures manquantes dans un journal annoncé complet.');
      }
      const maximum = key === 'maxCascadeDepth' || key === 'maxMatchesInCascade';
      const value = !values.length ? null : maximum ? Math.max(...values) : values.reduce((a, b) => a + b, 0);
      return [key, value] as const;
    });
    // Un solde manquant au dernier tour ne peut pas être remplacé par le dernier solde connu.
    const ipReached = turns.at(-1)?.seats[seat].ipReached ?? null;
    const elitePlacements = turns.reduce<number | null>((sum, turn) => {
      const count = turn.seats[seat].elitePlacements;
      return sum === null || count === null ? null : sum + count;
    }, turns.length ? 0 : null);
    return { ...Object.fromEntries(entries) as Record<RecordedMetric, number | null>, ipReached, elitePlacements };
  });
  return { ...data, turns, totals, coverage, peak, firstLoss, leadChange };
}
