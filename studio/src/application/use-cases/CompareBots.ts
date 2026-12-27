import type { GameStatsReader, BotComparisonResult, BotMatchup } from '../ports/GameStatsReader.ts';

export class CompareBots {
  private readonly reader: GameStatsReader;

  public constructor(reader: GameStatsReader) {
    this.reader = reader;
  }

  public execute(matchup: BotMatchup): Promise<BotComparisonResult> {
    return this.reader.compareBots(matchup);
  }
}
