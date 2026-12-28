import { z } from 'zod';
import type { SimulationGateway, SimulationConfig } from '@game-data/application';
import { gameStatsRequest } from './gameStatsRequest';

const id = z.string().min(1);
const player = z.object({ botId: id, commanderId: id });
const count = z.number().int().nonnegative();
const campaign = z.object({
  campaignId: id,
  status: z.enum(['running', 'stopping', 'stopped', 'completed', 'failed']),
  config: z.object({
    players: z.tuple([player, player]),
    games: count.positive(),
    swapSeats: z.boolean(),
    initialGridMode: z.enum(['shared', 'independent']),
    budgetMs: count.positive(),
    seed: count,
  }),
  completed: count,
  winsA: count,
  winsB: count,
  draws: count,
  interrupted: count,
  lastGameId: id.nullable(),
  error: z.string().nullable(),
});
const options = z.object({
  bots: z.array(z.object({ id })),
  commanders: z.array(z.object({ id, name: z.string() })),
  current: campaign.nullable(),
});

export class HttpSimulationGateway implements SimulationGateway {
  public options() { return gameStatsRequest('/simulations/options', options); }
  public start(config: SimulationConfig) { return gameStatsRequest('/simulations', campaign, config); }
  public read(id: string) { return gameStatsRequest('/simulations/' + encodeURIComponent(id), campaign); }
  public stop(id: string) { return gameStatsRequest('/simulations/' + encodeURIComponent(id) + '/stop', campaign, {}); }
}
