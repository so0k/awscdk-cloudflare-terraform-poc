import { CHOICES, type Choice } from '../../../site/src/choices';
import { askAt, LiveRoom, sse } from './live-room';

interface Stub { fetch(request: Request): Promise<Response> }
interface Env { ROOM: { idFromName(name: string): unknown; get(id: unknown): Stub }; KEY: string; CONDUCTOR_URL: string; CONDUCTOR_KEY: string }
interface Crossing { id: string; room: string; choice: Choice }
const MOST_SCREENS = 20;

/** Screens listen here. EventBridge delivers the crossings, with the key it was given. */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const code = /^\/api\/rooms\/([A-Z0-9]{4})\/events$/.exec(pathname)?.[1];
    if (code && request.method === 'GET') return env.ROOM.get(env.ROOM.idFromName(code)).fetch(request);
    if (pathname === '/crossings' && request.method === 'POST') {
      if (request.headers.get('x-room-key') !== env.KEY) return new Response(null, { status: 403 });
      const crossing = (await request.clone().json()) as Crossing;
      if (!/^[A-Z0-9]{4}$/.test(crossing.room) || !CHOICES.includes(crossing.choice)) return new Response(null, { status: 400 });
      return env.ROOM.get(env.ROOM.idFromName(crossing.room)).fetch(request);
    }
    return new Response(null, { status: 404 });
  },
};

/** One per room code. Keeps nothing: when the last screen leaves, the room is gone. */
export class Room {
  private readonly room: LiveRoom;
  private readonly seen = new Set<string>();
  constructor(_state: unknown, env: Env) { this.room = new LiveRoom(askAt(env.CONDUCTOR_URL, env.CONDUCTOR_KEY)); }

  public async fetch(request: Request): Promise<Response> {
    if (request.method === 'POST') {
      const { id, choice } = (await request.json()) as Crossing;
      if (!this.seen.has(id)) { // EventBridge may deliver twice
        if (this.seen.size >= 1000) this.seen.clear();
        this.seen.add(id);
        this.room.cross(choice);
      }
      return new Response(null, { status: 202 });
    }
    if (this.room.size >= MOST_SCREENS) return new Response(null, { status: 503 });
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(), writer = writable.getWriter(), encoder = new TextEncoder();
    const write = (text: string) => { writer.write(encoder.encode(text)).catch(leave); };
    const out = this.room.join((event, data) => write(sse(event, data)));
    const beat = setInterval(() => write(': still here\n\n'), 15_000); // CloudFront hangs up after 30 quiet seconds
    function leave() { clearInterval(beat); out(); }
    write(': joined\n\n');
    return new Response(readable, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
  }
}
