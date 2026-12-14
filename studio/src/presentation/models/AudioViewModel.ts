import type { LanguageInfo, VoiceInfo, TtsResult } from '@game-data/application';

export interface AudioViewModel {
  readonly serverStatus: 'unknown' | 'online' | 'offline';
  readonly languages: readonly LanguageInfo[];
  readonly languagesStatus: 'idle' | 'loading' | 'ready' | 'error';
  readonly voices: readonly VoiceInfo[];
  readonly voicesStatus: 'idle' | 'loading' | 'ready' | 'error';
  readonly generationStatus: 'idle' | 'loading' | 'ready' | 'error';
  readonly lastResult?: TtsResult;
  readonly error?: string;
}
