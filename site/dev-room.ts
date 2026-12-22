import { readFile } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';
import { askAt, LiveRoom, sse } from '../lib/room/runtime/live-room.ts';
import { CHOICES, type Choice } from './src/choices.ts';

/** Development only: the deployed room's code behind the same addresses, without AWS and Cloudflare. */
export function devRoom(): Plugin {
  const rooms = new Map<string, LiveRoom>(), phones = new Map<string, number>();
  const ROUTE = /^\/api\/rooms\/([A-Z0-9]{4})\/(phones|crossings|events)$/;
  /* The conductor `scripts/room.sh deploy` left behind, read each time so that a swap needs no restart. None: written lines. */
  const ask = async (choice: Choice) => {
    const conductor = await readFile(new URL('../logs/conductor.local.json', import.meta.url), 'utf8').then(JSON.parse, () => ({})) as { url?: string; key?: string };
    return askAt(conductor.url, conductor.key ?? '')(choice);
  };
  const text = async (req: IncomingMessage) => { let body = ''; for await (const chunk of req) if ((body += chunk).length > 200) break; return body; };
  return {
    name: 'dev-room',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const [, code, what] = ROUTE.exec(req.url ?? '') ?? [];
        if (!code) return next();
        const room = rooms.get(code) ?? new LiveRoom(ask);
        rooms.set(code, room);
        if (what === 'events' && req.method === 'GET') {
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }).write(': joined\n\n');
          req.on('close', room.join((event, data) => { res.write(sse(event, data)); }));
        } else if (what === 'phones' && req.method === 'POST') {
          const phone = crypto.randomUUID();
          phones.set(phone, 0);
          res.writeHead(201, { 'content-type': 'application/json' }).end(JSON.stringify({ phone }));
        } else if (what === 'crossings' && req.method === 'POST') {
          const choice = await text(req) as Choice, phone = String(req.headers['x-phone']), nextAt = phones.get(phone);
          if (!CHOICES.includes(choice)) { res.writeHead(400).end(); return; }
          if (nextAt === undefined || nextAt > Date.now()) { res.writeHead(nextAt === undefined ? 403 : 429).end(); return; }
          phones.set(phone, Date.now() + 1500);
          room.cross(choice);
          res.writeHead(202).end();
        } else res.writeHead(405).end();
      });
    },
  };
}
