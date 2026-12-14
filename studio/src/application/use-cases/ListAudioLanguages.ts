import type { AudioServerClient, LanguageInfo } from '../ports/AudioServerClient.ts';

export class ListAudioLanguages {
  private readonly client: Pick<AudioServerClient, 'listLanguages'>;

  constructor(client: Pick<AudioServerClient, 'listLanguages'>) {
    this.client = client;
  }

  execute(): Promise<LanguageInfo[]> {
    return this.client.listLanguages();
  }
}
