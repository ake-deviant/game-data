export interface Confrontation {
  readonly commanderA: string;
  readonly commanderB: string;
  readonly completedGames: number;
  readonly winsA: number;
  readonly winsB: number;
  readonly draws: number;
  readonly decisiveGames: number;
}

export function percentage(wins: number, games: number): number | null {
  return games === 0 ? null : 100 * wins / games;
}

/** Une ligne par paire hors miroir. Les sièges n'interviennent pas dans l'ordre A/B. */
export function analyseConfrontations(items: readonly Confrontation[], completeGames: number) {
  const seen = new Set<string>();
  let total = 0;
  const rows = items.map(item => {
    const { commanderA, commanderB, completedGames, winsA, winsB, draws, decisiveGames } = item;
    const key = JSON.stringify([commanderA, commanderB]);
    if (commanderA >= commanderB || seen.has(key)
      || decisiveGames !== winsA + winsB || completedGames !== decisiveGames + draws) {
      throw new Error('Paire de commandants ou effectifs incohérents.');
    }
    seen.add(key);
    total += completedGames;
    return {
      ...item,
      decisiveWinRateA: percentage(winsA, decisiveGames),
      decisiveWinRateB: percentage(winsB, decisiveGames),
      winRateA: percentage(winsA, completedGames),
      winRateB: percentage(winsB, completedGames),
    };
  });
  if (total !== completeGames) throw new Error('Le nombre de duels ne correspond pas au bilan.');
  return rows;
}
