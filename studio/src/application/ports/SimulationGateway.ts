export interface SimulationPlayer {
  readonly botId: string;
  readonly commanderId: string;
}

export interface SimulationConfig {
  readonly players: readonly [SimulationPlayer, SimulationPlayer];
  readonly games: number;
  readonly swapSeats: boolean;
  readonly initialGridMode: 'shared' | 'independent';
  readonly budgetMs: number;
  readonly seed: number;
}

export interface Campaign {
  readonly campaignId: string;
  readonly status: 'running' | 'stopping' | 'stopped' | 'completed' | 'failed';
  readonly config: SimulationConfig;
  readonly completed: number;
  readonly winsA: number;
  readonly winsB: number;
  readonly draws: number;
  readonly interrupted: number;
  readonly lastGameId: string | null;
  readonly error: string | null;
}

export interface SimulationOptions {
  readonly bots: readonly { id: string }[];
  readonly commanders: readonly { id: string; name: string }[];
  readonly current: Campaign | null;
}

export interface SimulationGateway {
  options(): Promise<SimulationOptions>;
  start(config: SimulationConfig): Promise<Campaign>;
  read(campaignId: string): Promise<Campaign>;
  stop(campaignId: string): Promise<Campaign>;
}
