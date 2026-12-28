import type { ParticipantNamesReader } from '@game-data/application';
import { participantGameIds, participantResponse, participantsPath } from './participantNamesContract';

export class HttpParticipantNamesReader implements ParticipantNamesReader {
  public async read(gameIds: readonly string[], signal: AbortSignal) {
    const params = new URLSearchParams();
    for (const id of gameIds) if (participantGameIds.element.safeParse(id).success) params.append('gameId', id);
    if (!params.size || params.size > 100) return [];
    const response = await fetch(participantsPath + '?' + params, {
      headers: { 'X-WHL-Participants-Read': '1' },
      mode: 'same-origin', cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(2200)]),
    });
    if (!response.ok) return [];
    const result = participantResponse.safeParse(await response.json());
    return result.success ? result.data.data.items : [];
  }
}
