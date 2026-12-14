import type { AudioServerClient, VoiceInfo } from '../ports/AudioServerClient.ts';

export class ListAudioVoices {
  private readonly client: Pick<AudioServerClient, 'listVoices'>;

  constructor(client: Pick<AudioServerClient, 'listVoices'>) {
    this.client = client;
  }

  execute(language: string): Promise<VoiceInfo[]> {
    return this.client.listVoices(language);
  }
}
