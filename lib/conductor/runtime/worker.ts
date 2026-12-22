import { ask, HEADERS, reply, SYSTEM } from './persona';

interface Env {
  AI: { run(model: string, input: unknown): Promise<{ response?: string; choices?: { message?: { content?: string } }[] }> };
  MODEL: string;
  KEY: string;
  LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.headers.get('authorization') === 'Bearer ' + env.KEY && !(await env.LIMIT.limit({ key: 'room' })).success) return new Response('{"error":"slow down"}', { status: 429, headers: HEADERS });
    const answer = await reply({ method: request.method, auth: request.headers.get('authorization'), key: env.KEY }, (await request.text()).slice(0, 40), async (choice) => {
      const out = await env.AI.run(env.MODEL, { messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: ask(choice) }], max_tokens: 400, reasoning_effort: 'low', temperature: 0.9 });
      return out.response ?? out.choices?.[0]?.message?.content;
    });
    return new Response(answer.body, { status: answer.status, headers: HEADERS });
  },
};
