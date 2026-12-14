import type { LanguageInfo, VoiceInfo, TtsResult } from '@game-data/application';
import type { AudioViewModel } from '../models/AudioViewModel.ts';

const DEFAULT: AudioViewModel = {
  serverStatus: 'unknown',
  languages: [],
  languagesStatus: 'idle',
  voices: [],
  voicesStatus: 'idle',
  generationStatus: 'idle',
};

export class AudioPresenter {
  private model: AudioViewModel = DEFAULT;
  private readonly listeners = new Set<() => void>();

  public getViewModel = () => this.model;
  public subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  public serverOnline(): void {
    this.update({ ...this.model, serverStatus: 'online' });
  }

  public serverOffline(): void {
    this.update({ ...this.model, serverStatus: 'offline' });
  }

  public loadingLanguages(): void {
    this.update({ ...this.model, languagesStatus: 'loading', languages: [] });
  }

  public languagesLoaded(languages: readonly LanguageInfo[]): void {
    this.update({ ...this.model, languagesStatus: 'ready', languages });
  }

  public languagesError(): void {
    this.update({ ...this.model, languagesStatus: 'error' });
  }

  public loadingVoices(): void {
    this.update({ ...this.model, voicesStatus: 'loading', voices: [] });
  }

  public voicesLoaded(voices: readonly VoiceInfo[]): void {
    this.update({ ...this.model, voicesStatus: 'ready', voices });
  }

  public voicesError(): void {
    this.update({ ...this.model, voicesStatus: 'error' });
  }

  public generating(): void {
    this.update({ ...this.model, generationStatus: 'loading', error: undefined });
  }

  public generated(result: TtsResult): void {
    this.update({ ...this.model, generationStatus: 'ready', lastResult: result });
  }

  public generationError(message: string): void {
    this.update({ ...this.model, generationStatus: 'error', error: message });
  }

  public resetGeneration(): void {
    this.update({ ...this.model, generationStatus: 'idle', lastResult: undefined, error: undefined });
  }

  private update(model: AudioViewModel): void {
    this.model = model;
    this.listeners.forEach((l) => l());
  }
}
