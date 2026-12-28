export const metrics = [
  'backlineDamage', 'healthLost', 'pawnPlacements', 'commanderPlacements', 'officerPlacements',
  'removals', 'recruited', 'skillActivations', 'pawnSkillActivations', 'skillTriggers', 'matches',
  'maxCascadeDepth', 'bonusMoves', 'spGained', 'spSpent', 'ipGained', 'ipSpent',
] as const;
export type DuelMetric = typeof metrics[number];
export type Seat = Readonly<Record<DuelMetric | 'healthBefore' | 'healthAfter', number | null>> & { readonly seat: 0 | 1 };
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
  readonly turns: readonly { readonly turnNumber: number; readonly seats: readonly [Seat, Seat] }[];
}

export function analyseDuel(data: DuelTurns) {
  const { turns, quality } = data;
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
  const totals = [0, 1].map(seat => {
    const entries = metrics.map(key => {
      const values = turns.map(t => t.seats[seat][key]).filter(v => v !== null);
      if (quality.complete && values.length !== turns.length) throw new Error('Mesures manquantes dans un journal annoncé complet.');
      const value = !values.length ? null : key === 'maxCascadeDepth' ? Math.max(...values) : values.reduce((a, b) => a + b, 0);
      return [key, value] as const;
    });
    return Object.fromEntries(entries) as Record<DuelMetric, number | null>;
  });
  return { ...data, totals, peak, firstLoss, leadChange };
}
