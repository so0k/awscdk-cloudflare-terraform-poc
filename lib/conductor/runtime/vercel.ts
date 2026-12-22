import { ask, HEADERS, reply, SYSTEM } from './persona';

export async function POST(request: Request): Promise<Response> {
  const answer = await reply({ method: 'POST', auth: request.headers.get('authorization'), key: process.env.KEY }, (await request.text()).slice(0, 40), async (choice) => {
    const res = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST',
      // Vercel gives every invocation a short-lived identity token; the gateway takes it in place of a key
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + request.headers.get('x-vercel-oidc-token') },
      body: JSON.stringify({ model: process.env.MODEL, max_tokens: 60, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: ask(choice) }] }),
    });
    if (!res.ok) throw new Error('gateway: ' + res.status + ' ' + (await res.text()).slice(0, 200));
    return ((await res.json()) as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content;
  });
  return new Response(answer.body, { status: answer.status, headers: HEADERS });
}
