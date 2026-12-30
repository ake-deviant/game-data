import { z } from 'zod';

export const participantsPath = '/api/studio-participants';
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export const participantGameIds = z.array(id).min(1).max(100);
const row = z.strictObject({ gameId: id, playerId: id, pseudo: z.string().min(1).max(64) });
export const participantResponse = z.strictObject({
  success: z.literal(true),
  data: z.strictObject({ items: z.array(row).max(200) }),
});
