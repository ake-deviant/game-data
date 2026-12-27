import type { ManageSimulations } from '@game-data/application';
import type { SimulationPresenter } from '../presenters/SimulationPresenter.ts';

export class SimulationController {
  private version = 0;
  private polling = false;

  public constructor(
    private readonly service: ManageSimulations,
    private readonly presenter: SimulationPresenter,
  ) {}

  public async load() {
    if (this.presenter.getViewModel().pending) return;
    ++this.version;
    this.presenter.pending('options');
    try {
      const options = await this.service.options();
      this.presenter.loaded(options.current ?? undefined, options);
    } catch (error) {
      this.failed(error);
    }
  }

  public async start() {
    const { pending, active, config, options } = this.presenter.getViewModel();
    if (pending || active || !options || !config) return;
    ++this.version;
    this.presenter.pending('start');
    try {
      this.presenter.loaded(await this.service.start(config, options));
    } catch (error) {
      this.failed(error);
    }
  }

  public async stop() {
    const { pending, campaign } = this.presenter.getViewModel();
    if (pending || campaign?.status !== 'running') return;
    ++this.version;
    this.presenter.pending('stop');
    try {
      this.presenter.loaded(await this.service.stop(campaign.campaignId));
    } catch (error) {
      this.failed(error);
    }
  }

  public async poll() {
    const { pending, campaign, active } = this.presenter.getViewModel();
    if (pending || !active || !campaign || this.polling) return;
    this.polling = true;
    const version = this.version;
    try {
      const result = await this.service.read(campaign.campaignId);
      if (version === this.version) this.presenter.loaded(result);
    } catch (error) {
      if (version === this.version) this.failed(error);
    } finally {
      this.polling = false;
    }
  }

  private failed(error: unknown) {
    this.presenter.error(error instanceof Error ? error.message : 'Simulation indisponible.');
  }
}
