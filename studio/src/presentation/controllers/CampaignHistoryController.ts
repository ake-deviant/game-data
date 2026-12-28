import { type ListRecordedGames, type RecordedGame } from '@game-data/application';

export type CampaignGame = RecordedGame & { campaignId: string };

interface History {
  latest?: RecordedGame;
  campaigns: readonly CampaignGame[];
  nextPage?: number;
  loading: boolean;
  error?: string;
}

export class CampaignHistoryController {
  private readonly listeners = new Set<() => void>();
  private model: History = { campaigns: [], loading: false };
  private generation = 0;

  public constructor(private readonly games: ListRecordedGames) {}

  public getViewModel = () => this.model;
  public subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private present(model: History) {
    this.model = model;
    this.listeners.forEach(listener => listener());
  }

  public async load(page = 1) {
    const request = ++this.generation;
    const previous: History = page === 1 ? { campaigns: [], loading: false } : this.model;
    this.present({ ...previous, loading: true, error: undefined });
    try {
      const result = await this.games.execute({ mode: 'bot-vs-bot', page, pageSize: 100 });
      if (request !== this.generation) return;
      // L’historique est trié par début décroissant. Une campagne peut chevaucher deux pages.
      const campaigns = new Map(previous.campaigns.map(game => [game.campaignId, game]));
      for (const game of result.items) {
        const { campaignId } = game;
        if (campaignId && !campaigns.has(campaignId)) campaigns.set(campaignId, { ...game, campaignId });
      }
      this.present({
        campaigns: [...campaigns.values()], loading: false,
        latest: previous.latest ?? result.items[0],
        nextPage: page < result.totalPages ? page + 1 : undefined,
      });
    } catch {
      if (request === this.generation) this.present({ ...previous, loading: false,
        error: 'Historique des bots indisponible. Vérifiez le serveur de jeu et son stockage.' });
    }
  }

  public async campaign(campaignId: string): Promise<readonly RecordedGame[]> {
    const PAGE_SIZE = 100;
    const MAX_PAGES = 3;
    const all: RecordedGame[] = [];
    let total = 0;
    for (let p = 1; p <= MAX_PAGES; p++) {
      const result = await this.games.execute({ mode: 'bot-vs-bot', campaignId, page: p, pageSize: PAGE_SIZE });
      if (p === 1) total = result.total;
      if (result.total !== total || result.items.some(game => game.campaignId !== campaignId || game.mode !== 'bot-vs-bot')) {
        throw new Error('Historique incomplet ou différent de la campagne choisie. Actualisez pour réessayer.');
      }
      all.push(...result.items);
      if (p >= result.totalPages) break;
    }
    if (all.length !== total || new Set(all.map(game => game.gameId)).size !== total) {
      throw new Error('Historique incomplet ou différent de la campagne choisie. Actualisez pour réessayer.');
    }
    return all;
  }
}
