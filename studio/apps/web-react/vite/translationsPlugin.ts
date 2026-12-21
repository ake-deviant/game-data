import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { z } from 'zod';
import { TranslationProblem } from '@game-data/domain';
import { TranslationConflict, type ManageTranslations } from '@game-data/application';

const key = z.string().min(1).max(200);
const version = z.number().int().nonnegative();
const code = z.string().min(2).max(32);
const text = z.string().max(5000);
const edit = z.object({ value: text, reviewed: z.boolean(), locked: z.boolean() });
const requestSchema = z.object({
  revision: version,
  command: z.discriminatedUnion('type', [
    z.object({ type: z.literal('prepare'), kind: z.enum(['skill', 'puzzle', 'objective']),
      id: z.string().min(1).max(120), english: text, description: text }),
    z.object({ type: z.literal('language'), code, name: z.string().min(1).max(60) }),
    z.object({ type: z.literal('key'), key, context: z.string().max(300), english: text }),
    z.object({ type: z.literal('edit'), key, changes: z.record(code, edit) }),
    z.object({ type: z.literal('import'), language: code, proposals: z.array(z.object({
      key, englishVersion: version, targetVersion: version, value: text,
    })).min(1).max(10000) }),
  ]),
});

export function translationsPlugin(translations: ManageTranslations): Plugin {
  const handle = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url !== '/api/catalog/translations') return next();
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    try {
      if (req.method === 'GET') return send(200, await translations.list());
      if (req.method !== 'POST') return send(405, { error: 'Méthode inconnue.' });
      if (req.headers['content-type']?.split(';')[0] !== 'application/json')
        return send(415, { error: 'JSON attendu.' });
      let size = 0;
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 8_000_000) return send(413, { error: 'Lot trop volumineux.' });
        chunks.push(chunk);
      }
      let input: unknown;
      try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return send(400, { error: 'Format JSON incorrect.' }); }
      const result = requestSchema.safeParse(input);
      if (!result.success) return send(400, { error: 'Vérifiez les champs et la longueur des textes.' });
      return send(200, await translations.change(result.data.revision, result.data.command));
    } catch (error) {
      if (error instanceof TranslationConflict) return send(409, { error: error.message });
      if (error instanceof TranslationProblem) return send(422, { error: error.message });
      console.error(error);
      send(500, { error: 'Accès au catalogue impossible. Vérifiez le fichier interne et les droits d’écriture.' });
    }
  };
  return {
    name: 'studio-translations',
    configureServer(server) { server.middlewares.use(handle); },
    configurePreviewServer(server) { server.middlewares.use(handle); },
  };
}
