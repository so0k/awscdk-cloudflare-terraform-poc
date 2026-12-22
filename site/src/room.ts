import { CHOICES, type Choice } from './choices';

/**
 * The live room, as the page and the phones see it. Deployed: lib/room. Locally: dev-room.ts, the same room code.
 *   POST /api/rooms/<code>/phones      an id for this phone
 *   POST /api/rooms/<code>/crossings   one send; the id allows one every 1.5 seconds
 *   GET  /api/rooms/<code>/events      server-sent: crossings (a batch), thinking and remark (the conductor)
 */
export type FromConductor = { id: number; choice: Choice } | { id: number; text: string };
const crossings = new Set<(choice: Choice) => void>(), conductor = new Set<(said: FromConductor) => void>();
const subscribe = <T>(to: Set<T>) => (listener: T): (() => void) => { to.add(listener); return () => { to.delete(listener); }; };
export const onCrossing = subscribe(crossings), onConductor = subscribe(conductor);

let phone: Promise<string> | undefined;
const newPhone = async (code: string): Promise<string> => {
  const res = await fetch(`/api/rooms/${code}/phones`, { method: 'POST' });
  if (!res.ok) throw new Error(`phones: ${res.status}`);
  return ((await res.json()) as { phone: string }).phone;
};

export async function sendCrossing(code: string, choice: Choice): Promise<'sent' | 'too fast' | 'failed'> {
  try {
    for (let again = false; ; again = true) {
      const res = await fetch(`/api/rooms/${code}/crossings`, { method: 'POST', body: choice, headers: { 'x-phone': await (phone ??= newPhone(code)) } });
      if (res.ok) return 'sent';
      if (res.status === 429) return 'too fast';
      if (res.status !== 403 || again) return 'failed';
      phone = undefined; // the id has expired: get another one, once
    }
  } catch { phone = undefined; return 'failed'; }
}

export function joinRoom(code: string): () => void {
  const source = new EventSource(`/api/rooms/${code}/events`);
  const on = (event: string, tell: (data: never) => void) => source.addEventListener(event, (e) => tell(JSON.parse((e as MessageEvent<string>).data) as never));
  on('crossings', (batch: Choice[]) => batch.filter((c) => CHOICES.includes(c)).forEach((c) => crossings.forEach((l) => l(c))));
  for (const event of ['thinking', 'remark']) on(event, (said: FromConductor) => conductor.forEach((l) => l(said)));
  return () => source.close();
}

/** Four characters that are hard to misread. ?room= wins, then the one this tab already had. */
export function roomCode(): string {
  const asked = new URLSearchParams(location.search).get('room')?.toUpperCase();
  if (asked && /^[A-Z0-9]{4}$/.test(asked)) return asked;
  const kept = sessionStorage.getItem('room');
  if (kept) return kept;
  const letters = 'ACDEFHJKLMNPQRTUVWXY34679';
  const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => letters[n % letters.length]).join('');
  sessionStorage.setItem('room', code);
  return code;
}
