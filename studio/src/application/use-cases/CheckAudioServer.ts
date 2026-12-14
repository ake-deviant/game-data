import type { AudioServerClient } from '../ports/AudioServerClient.ts';

export class CheckAudioServer {
  private readonly client: Pick<AudioServerClient, 'health'>;

  constructor(client: Pick<AudioServerClient, 'health'>) {
    this.client = client;
  }

  execute(): Promise<boolean> {
    return this.client.health();
  }
}
