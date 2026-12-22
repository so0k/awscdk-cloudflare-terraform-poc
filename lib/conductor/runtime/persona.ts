import { CHOICES, type Choice } from '../../../site/src/choices';

/** The remark has to fit on one line of the live room. */
const LONGEST = 64;

export const SYSTEM = [
  'You are the conductor of a metro where every line is a service that engineers connect to their AWS account.',
  'When a train arrives you say one short, dry, warm joke about life with that service. You are the funny colleague, not a marketer.',
  'Rules:',
  '- One complete, natural sentence of 6 to 11 words, under 60 characters.',
  '- The joke must make sense to an engineer and be about what the service is used for.',
  '- Tease the engineer or their habits, never the company or its product.',
  '- No question marks, emoji, quotation marks, hashtags, puns on the name, or filler such as "apparently".',
  'The tone, from other lines (never repeat these):',
  '- Email: Delivered, opened, ignored. Working as designed.',
  '- Feature flags: Shipped to everyone, turned on for nobody.',
  '- Search: Someone typed a space first. Found nothing.',
  '- Backups: Tested yearly, by accident.',
].join('\n');

const ABOUT: Record<Choice, string> = {
  Cloudflare: 'Cloudflare: DNS, CDN, firewall and code at the edge',
  GitHub: 'GitHub: code, pull requests and CI workflows',
  Datadog: 'Datadog: dashboards, monitors and alerts',
  Anthropic: 'Anthropic: Claude, an AI agent that can work inside the account',
  Neon: 'Neon: serverless Postgres with database branches that sleeps when idle',
  Snowflake: 'Snowflake: a data warehouse for reports and analytics',
  Stripe: 'Stripe: payments, webhooks and invoices',
  'Something else': 'an unnamed service; nobody said which',
};
/** A different way in each time, or a small model tells the same joke all evening. */
const ANGLES = ['a Friday deploy', 'the on-call phone', 'a pull request nobody reviewed', 'the finance team', 'a security review', 'a demo in five minutes', 'the intern', 'documentation', 'a Monday morning', 'the architecture diagram', 'a quick fix from two years ago', 'the staging environment'];

/** Only the eight choices get through: nobody can send the model text of their own. */
export const asChoice = (body: string): Choice | undefined => CHOICES.find((c) => c === body);
export const ask = (choice: Choice): string =>
  `Arriving now: ${ABOUT[choice]}. If it helps, work in ${ANGLES[Math.floor(Math.random() * ANGLES.length)]}. Reply with the joke only.`;

/** One clean line, or nothing if it does not fit. */
export function tidy(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim().split('\n')[0].replace(/^["'\u201c]+|["'\u201d]+$/g, '').trim();
  return text && text.length <= LONGEST ? text : undefined;
}

/** The whole HTTP side, for every runtime: `write` is the only part that differs. */
export async function reply(caller: { method: string; auth?: string | null; key?: string }, body: string, write: (choice: Choice) => Promise<unknown>): Promise<{ status: number; body: string }> {
  if (!caller.key || caller.auth !== 'Bearer ' + caller.key) return { status: 403, body: '{"error":"not for you"}' };
  if (caller.method !== 'POST') return { status: 405, body: '{"error":"POST a choice"}' };
  const choice = asChoice(body);
  if (!choice) return { status: 400, body: '{"error":"unknown choice"}' };
  try {
    const text = tidy(await write(choice)) ?? tidy(await write(choice)); // too long: one more try
    return text ? { status: 200, body: JSON.stringify({ text }) } : { status: 502, body: '{"error":"no usable answer"}' };
  } catch (e) {
    console.error(e);
    return { status: 502, body: '{"error":"the model did not answer"}' };
  }
}
export const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
