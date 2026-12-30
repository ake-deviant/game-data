import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import https from 'node:https';
import type { Plugin } from 'vite';
import { participantGameIds, participantResponse, participantsPath } from '../src/adapters/participantNamesContract.ts';

const localHost = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

export function participantsProxy(target: string): Plugin {
  return {
    name: 'studio-participants',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith(participantsPath)) return next();
        void relayParticipants(request, response, target);
      });
    },
  };
}

function isLocalRead(req: IncomingMessage) {
  const { host, origin, referer } = req.headers;
  return req.method === 'GET'
    && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
    && host && localHost.test(host)
    && (!origin || origin === 'http://' + host)
    && (!referer || referer.startsWith('http://' + host + '/'))
    && req.headers['sec-fetch-site'] === 'same-origin'
    && req.headers['x-whl-participants-read'] === '1'
    && !Object.keys(req.headers).some(key => /^(forwarded$|x-forwarded-|x-real-ip$|via$)/.test(key));
}

// Requête serveur à serveur sans cookies, en-têtes de navigation ni redirections.
function readLocal(target: URL, ids: Set<string>): Promise<unknown> {
  const params = new URLSearchParams({ replayVersion: '1' });
  for (const id of ids) params.append('gameId', id);
  const transport = target.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = transport.request({
      hostname: target.hostname === '[::1]' ? '::1' : '127.0.0.1', port: target.port || undefined,
      method: 'GET', path: '/api/replays/participants?' + params,
      agent: false, headers: { Host: target.host, 'X-WHL-Replays': '1' },
      signal: AbortSignal.timeout(1600),
    }, response => {
      response.on('error', reject);
      if (response.statusCode !== 200 || !response.headers['content-type']?.startsWith('application/json')) {
        response.destroy();
        return reject();
      }
      const chunks: Buffer[] = [];
      let bytes = 0;
      response.on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > 192 * 1024) {
          response.destroy();
          reject();
        } else chunks.push(chunk);
      });
      response.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch { reject(); }
      });
    });
    request.on('error', reject);
    request.end();
  });
}

export async function relayParticipants(req: IncomingMessage, res: ServerResponse, target: string) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  const reject = (status: number) => {
    res.statusCode = status;
    res.end('{"success":false}');
  };
  if (!isLocalRead(req) || !req.url?.startsWith(participantsPath + '?')) return reject(403);
  const query = new URLSearchParams(req.url.slice(participantsPath.length + 1));
  const parsed = participantGameIds.safeParse(query.getAll('gameId'));
  if (!parsed.success || parsed.data.length !== query.size) return reject(400);
  const ids = new Set(parsed.data);
  try {
    const server = new URL(target);
    if (!localHost.test(server.host) || !['http:', 'https:'].includes(server.protocol)
      || server.username || server.password || server.pathname !== '/' || server.search || server.hash) return reject(403);
    const result = participantResponse.safeParse(await readLocal(server, ids));
    if (!result.success || result.data.data.items.some(item => !ids.has(item.gameId))) return reject(502);
    res.end(JSON.stringify(result.data));
  } catch {
    reject(503);
  }
}
