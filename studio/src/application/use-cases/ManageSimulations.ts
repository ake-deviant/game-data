import type { SimulationGateway, SimulationConfig, SimulationOptions } from '../ports/SimulationGateway.ts';

export const simulationLimits = {
  games: { min: 1, max: 100 },
  budgetMs: { min: 100, max: 10000 },
  seed: { min: 0, max: 2147483647 },
} as const;

export class ManageSimulations {
  private readonly gateway: SimulationGateway;

  public constructor(gateway: SimulationGateway) {
    this.gateway = gateway;
  }

  public options() { return this.gateway.options(); }
  public read(id: string) { return this.gateway.read(id); }
  public stop(id: string) { return this.gateway.stop(id); }

  public start(config: SimulationConfig, options: SimulationOptions) {
    for (const player of config.players) {
      if (!options.bots.some(bot => bot.id === player.botId)
        || !options.commanders.some(commander => commander.id === player.commanderId)) {
        throw new Error('Choisissez un bot et un commandant disponibles pour chaque participant.');
      }
    }
    for (const key of ['games', 'budgetMs', 'seed'] as const) {
      const { min, max } = simulationLimits[key];
      if (!Number.isInteger(config[key]) || config[key] < min || config[key] > max) {
        throw new Error('Vérifiez le nombre de parties, le temps de calcul et la graine.');
      }
    }
    return this.gateway.start(config);
  }
}
