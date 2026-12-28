import { z } from 'zod';

const envelope = z.discriminatedUnion('success', [
  z.object({ success: z.literal(true), data: z.unknown() }),
  z.object({ success: z.literal(false), error: z.object({ message: z.string() }) }),
]);

export async function gameStatsRequest<T>(path: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  const response = await fetch('/api/game-stats' + path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    ...(body === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  }).catch(() => { throw new Error('Serveur de jeu inaccessible. Vérifiez la connexion.'); });
  const parsed = envelope.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error(`Réponse inattendue du serveur de jeu (HTTP ${response.status}).`);
  if (!parsed.data.success) throw new Error(parsed.data.error.message);
  const data = schema.safeParse(parsed.data.data);
  if (!response.ok || !data.success) throw new Error('Données de statistiques invalides.');
  return data.data;
}
