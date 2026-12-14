import type { CheckAudioServer, ListAudioLanguages, ListAudioVoices, GenerateSpeech, TtsRequest } from '@game-data/application';
import type { AudioPresenter } from '../presenters/AudioPresenter.ts';

export class AudioController {
  private generateVersion = 0;

  public constructor(
    private readonly checkServer: Pick<CheckAudioServer, 'execute'>,
    private readonly listLanguages: Pick<ListAudioLanguages, 'execute'>,
    private readonly listVoices: Pick<ListAudioVoices, 'execute'>,
    private readonly generateSpeech: Pick<GenerateSpeech, 'execute'>,
    private readonly presenter: AudioPresenter,
  ) {}

  public async initialize(): Promise<void> {
    const online = await this.checkServer.execute();
    if (online) {
      this.presenter.serverOnline();
      await this.loadLanguages();
    } else {
      this.presenter.serverOffline();
    }
  }

  public async loadLanguages(): Promise<void> {
    this.presenter.loadingLanguages();
    try {
      const languages = await this.listLanguages.execute();
      this.presenter.languagesLoaded(languages);
    } catch {
      this.presenter.languagesError();
    }
  }

  public async loadVoices(language: string): Promise<void> {
    this.presenter.loadingVoices();
    try {
      const voices = await this.listVoices.execute(language);
      this.presenter.voicesLoaded(voices);
    } catch {
      this.presenter.voicesError();
    }
  }

  public async generate(req: TtsRequest): Promise<void> {
    const version = ++this.generateVersion;
    this.presenter.generating();
    try {
      const result = await this.generateSpeech.execute(req);
      if (version !== this.generateVersion) return;
      this.presenter.generated(result);
    } catch (err) {
      if (version !== this.generateVersion) return;
      const message = err instanceof Error ? err.message : 'Erreur inattendue lors de la génération.';
      this.presenter.generationError(message);
    }
  }

  public resetGeneration(): void {
    this.presenter.resetGeneration();
  }
}
