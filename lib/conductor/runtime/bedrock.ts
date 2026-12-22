import { createHash, createHmac } from 'node:crypto';
import { ask, HEADERS, reply } from './persona';

const region = process.env.AWS_REGION!, host = `bedrock.${region}.amazonaws.com`;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const mac = (key: string | Buffer, s: string) => createHmac('sha256', key).update(s).digest();

/** One request to the managed agents API, signed (Signature Version 4) as this function's role. */
async function call<T>(method: string, path: string, query = '', body = ''): Promise<T> {
  const now = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), scope = `${now.slice(0, 8)}/${region}/bedrock/aws4_request`;
  const headers: Record<string, string> = {
    'anthropic-beta': 'managed-agents-2026-04-01', 'anthropic-version': '2023-06-01', 'content-type': 'application/json',
    host, 'x-amz-date': now, 'x-amz-security-token': process.env.AWS_SESSION_TOKEN!,
  };
  const names = Object.keys(headers).sort(), signed = names.join(';');
  const canonical = [method, `/anthropic/v1/${path}`, query, ...names.map((n) => `${n}:${headers[n]}`), '', signed, sha(body)].join('\n');
  const key = scope.split('/').reduce<string | Buffer>((k, part) => mac(k, part), `AWS4${process.env.AWS_SECRET_ACCESS_KEY}`);
  const signature = createHmac('sha256', key).update(['AWS4-HMAC-SHA256', now, scope, sha(canonical)].join('\n')).digest('hex');
  const { host: _, ...sent } = headers;
  const res = await fetch(`https://${host}/anthropic/v1/${path}${query && `?${query}`}`, {
    method, body: body || undefined,
    headers: { ...sent, authorization: `AWS4-HMAC-SHA256 Credential=${process.env.AWS_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signed}, Signature=${signature}` },
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json() as Promise<T>;
}

interface Event { type: string; content?: { type: string; text?: string }[] }

export const handler = async (event: { headers: Record<string, string | undefined>; body?: string; isBase64Encoded?: boolean; requestContext: { http: { method: string } } }) => {
  const body = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '';
  const answer = await reply({ method: event.requestContext.http.method, auth: event.headers.authorization, key: process.env.KEY }, body, async (choice) => {
    const session = await call<{ id: string }>('POST', 'sessions', '', JSON.stringify({
      agent: process.env.AGENT_ID, environment_id: process.env.ENVIRONMENT_ID,
      initial_events: [{ type: 'user.message', content: [{ type: 'text', text: ask(choice) }] }],
    }));
    try {
      for (let i = 0; i < 20; i++) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        const { data } = await call<{ data: Event[] }>('GET', `sessions/${session.id}/events`, 'order=desc');
        if (data.some((e) => e.type === 'session.status_idle')) return data.find((e) => e.type === 'agent.message')?.content?.find((c) => c.type === 'text')?.text;
      }
      throw new Error('no answer within 10 seconds');
    } finally {
      await call('DELETE', `sessions/${session.id}`).catch((e) => console.error(e));
    }
  });
  return { statusCode: answer.status, headers: HEADERS, body: answer.body };
};
