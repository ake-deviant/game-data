import type { AudioServerClient, TtsRequest, TtsResult } from '../ports/AudioServerClient.ts';

export class GenerateSpeech {
  private readonly client: Pick<AudioServerClient, 'generateSpeech'>;

  constructor(client: Pick<AudioServerClient, 'generateSpeech'>) {
    this.client = client;
  }

  execute(req: TtsRequest, signal?: AbortSignal): Promise<TtsResult> {
    return this.client.generateSpeech(req, signal);
  }
}
