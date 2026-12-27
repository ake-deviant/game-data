import type { Campaign, SimulationConfig, SimulationOptions, BotMatchup } from '@game-data/application';

interface SimulationViewModel {
  readonly pending?: 'options' | 'start' | 'stop';
  readonly options?: SimulationOptions;
  readonly config?: SimulationConfig;
  readonly campaign?: Campaign;
  readonly active: boolean;
  readonly error?: string;
}

function defaults(options: SimulationOptions): SimulationConfig {
  const player = (id: string) => ({
    botId: options.bots.some(bot => bot.id === id) ? id : '',
    commanderId: options.commanders.some(cmd => cmd.id === 'Safari') ? 'Safari' : '',
  });
  return {
    players: [player('heuristic-v4'), player('heuristic-v5')],
    games: 2, swapSeats: true, initialGridMode: 'shared', budgetMs: 2000, seed: 27,
  };
}

export function campaignMatchup({ config, campaignId }: Campaign): BotMatchup {
  const [a, b] = config.players;
  return { campaignId, botA: a.botId, botB: b.botId, commanderA: a.commanderId, commanderB: b.commanderId };
}

export class SimulationPresenter {
  private model: SimulationViewModel = { active: false };
  private readonly listeners = new Set<() => void>();
  public getViewModel = () => this.model;
  public subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  public pending(pending: SimulationViewModel['pending']) { this.update({ pending, error: undefined }); }
  public error(message: string) { this.update({ pending: undefined, error: message }); }

  public loaded(campaign?: Campaign, options = this.model.options) {
    const active = campaign?.status === 'running' || campaign?.status === 'stopping';
    const config = active ? campaign.config : this.model.config ?? (options && defaults(options));
    this.update({ options, config, campaign, active, pending: undefined, error: undefined });
  }

  public edit(config: SimulationConfig) {
    if (!this.model.active && !this.model.pending) this.update({ config });
  }

  private update(patch: Partial<SimulationViewModel>) {
    this.model = { ...this.model, ...patch };
    this.listeners.forEach(listener => listener());
  }
}
