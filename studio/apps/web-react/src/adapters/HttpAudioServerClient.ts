import { z } from 'zod';
import type { AudioServerClient, TtsRequest, TtsResult, LanguageInfo, VoiceInfo } from '@game-data/application';
import { AudioServerError } from '@game-data/application';

const BASE = '/api/audio';

const variantSchema = z.object({
  id: z.string(),
  is_default: z.boolean(),
  downloaded: z.boolean(),
});

const languageSchema = z.object({
  code: z.string(),
  name: z.string(),
  default_variant: z.string(),
  variants: z.array(variantSchema),
});

const voiceSchema = z.object({
  id: z.string(),
  display_name: z.string(),
  language: z.string().nullable(),
  license: z.string(),
  attribution_required: z.boolean().nullable(),
  attribution_text: z.string().nullable(),
  allowed: z.boolean(),
  requires_voice_cloning: z.boolean(),
  usable_languages: z.array(z.string()),
});

async function toAudioError(res: Response): Promise<AudioServerError> {
  try {
    const body = await res.json() as { error?: { code?: string; message?: string; details?: Record<string, unknown> } };
    const e = body.error ?? {};
    return new AudioServerError(res.status, e.code ?? 'http_error', e.message ?? res.statusText, e.details ?? {});
  } catch {
    return new AudioServerError(res.status, 'http_error', res.statusText);
  }
}

export class HttpAudioServerClient implements AudioServerClient {
  public async health(): Promise<boolean> {
    try {
      const res = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(5000) });
      return res.ok;
    } catch {
      return false;
    }
  }

  public async listLanguages(): Promise<LanguageInfo[]> {
    const res = await fetch(`${BASE}/api/v1/languages?model=pocket-tts`);
    if (!res.ok) throw await toAudioError(res);
    const body = await res.json() as { languages: unknown };
    return z.array(languageSchema).parse(body.languages);
  }

  public async listVoices(language: string): Promise<VoiceInfo[]> {
    const res = await fetch(`${BASE}/api/v1/voices?model=pocket-tts&language=${encodeURIComponent(language)}`);
    if (!res.ok) throw await toAudioError(res);
    const body = await res.json() as { voices: unknown };
    const voices = z.array(voiceSchema).parse(body.voices);
    return voices.filter((v) => v.allowed && !v.requires_voice_cloning);
  }

  public async generateSpeech(req: TtsRequest, signal?: AbortSignal): Promise<TtsResult> {
    for (let attempt = 1; ; attempt++) {
      const res = await fetch(`${BASE}/api/v1/tts/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'pocket-tts', ...req }),
        signal: signal ?? AbortSignal.timeout(5 * 60_000),
      });

      if (res.ok) {
        const h = (name: string) => res.headers.get(name) ?? '';
        return {
          wav: await res.blob(),
          model: h('X-Model'),
          variant: h('X-Model-Variant'),
          language: h('X-Language'),
          voice: h('X-Voice'),
          sampleRate: Number(h('X-Sample-Rate')),
          audioDurationMs: Number(h('X-Audio-Duration-Ms')),
          generationTimeMs: Number(h('X-Generation-Time-Ms')),
          modelLoadTimeMs: Number(h('X-Model-Load-Time-Ms')),
        };
      }

      const error = await toAudioError(res);
      if (error.code === 'server_busy' && attempt < 3) {
        const wait = Number(res.headers.get('Retry-After') ?? 5) * 1000;
        await new Promise<void>((r) => setTimeout(r, wait));
        continue;
      }
      throw error;
    }
  }
}
