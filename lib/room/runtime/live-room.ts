import type { Choice } from '../../../site/src/choices';
import { written } from '../../../site/src/estate/written';

export type Send = (event: 'crossings' | 'thinking' | 'remark', data: unknown) => void;
const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

/**
 * One room, wherever it runs: a Durable Object when deployed, the dev server locally. Sends reach every screen in small
 * batches. One conductor answers for the whole room, one remark at a time; when it is free again it takes the latest send.
 */
export class LiveRoom {
  private readonly screens = new Set<Send>();
  private batch: Choice[] = [];
  private next?: Choice;
  private busy = false;
  private last = '';
  constructor(private readonly ask: (choice: Choice) => Promise<string | undefined>) {}

  public get size(): number { return this.screens.size; }

  public join(send: Send): () => void {
    this.screens.add(send);
    return () => { this.screens.delete(send); };
  }

  public cross(choice: Choice): void {
    if (!this.screens.size) return;
    if (this.batch.push(choice) === 1) setTimeout(() => { this.tell('crossings', this.batch); this.batch = []; }, 100);
    this.next = choice;
    if (!this.busy) void this.conduct();
  }

  private tell(event: Parameters<Send>[0], data: unknown): void { this.screens.forEach((send) => send(event, data)); }

  private async conduct(): Promise<void> {
    this.busy = true;
    while (this.next && this.screens.size) {
      const choice = this.next, id = Date.now();
      this.next = undefined;
      this.tell('thinking', { id, choice });
      const text = this.last = await this.ask(choice).catch((e) => { console.warn(String(e)); return undefined; }) ?? written(choice, this.last);
      this.tell('remark', { id, text });
      // The screens hold it until the train is in (2 s), type it out and leave it up for a moment
      await wait(Math.max(0, id + 2000 - Date.now()) + text.length * 32 + 2000);
    }
    this.busy = false;
  }
}

/** Asks a deployed conductor. No address: written lines only. */
export const askAt = (url: string | undefined, key: string) => async (choice: Choice): Promise<string | undefined> => {
  if (!url?.startsWith('https://')) return undefined;
  const res = await fetch(url, { method: 'POST', body: choice, headers: { authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error('conductor: ' + res.status + ' ' + (await res.text()).slice(0, 200));
  const { text } = (await res.json()) as { text?: unknown };
  return typeof text === 'string' && text ? text : undefined;
};

/** One server-sent event. */
export const sse = (event: string, data: unknown): string => 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n';
