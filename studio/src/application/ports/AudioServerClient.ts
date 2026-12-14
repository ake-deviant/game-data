export interface TtsRequest {
  text: string;
  voice?: string;
  language?: string;
  variant?: string;
}

export interface TtsResult {
  wav: Blob;
  model: string;
  variant: string;
  language: string;
  voice: string;
  sampleRate: number;
  audioDurationMs: number;
  generationTimeMs: number;
  modelLoadTimeMs: number;
}

export interface VoiceInfo {
  id: string;
  display_name: string;
  language: string | null;
  license: string;
  attribution_required: boolean | null;
  attribution_text: string | null;
  allowed: boolean;
  requires_voice_cloning: boolean;
  usable_languages: string[];
}

export interface LanguageInfo {
  code: string;
  name: string;
  default_variant: string;
  variants: { id: string; is_default: boolean; downloaded: boolean }[];
}

export class AudioServerError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(`${code}: ${message}`);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface AudioServerClient {
  health(): Promise<boolean>;
  listLanguages(): Promise<LanguageInfo[]>;
  listVoices(language: string): Promise<VoiceInfo[]>;
  generateSpeech(req: TtsRequest, signal?: AbortSignal): Promise<TtsResult>;
}
