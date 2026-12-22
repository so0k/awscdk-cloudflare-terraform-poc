// Lambda handler, bundled by NodejsFunction (esbuild, locally) into a file asset. HTTP API payload format 2.0.
interface HttpEvent { rawPath: string; requestContext: { requestId: string } }
interface HttpResult { statusCode: number; headers: Record<string, string>; body: string }

const PAGE = `<!doctype html><meta charset="utf-8"><title>cdktn bridge + Cloudflare</title>
<style>body{font:16px/1.5 system-ui;max-width:42rem;margin:3rem auto;padding:0 1rem}code{background:#eee;padding:0 .2em}</style>
<h1>aws-cdk L2s + Cloudflare, one Terraform state</h1>
<p>This page comes from a Lambda behind an API Gateway HTTP API, written with <code>aws-cdk-lib</code> L2 constructs
and synthesized to Terraform by the cdktn awscdk bridge. Cloudflare's CDN sits in front of it. The DNS records, the
per-host Full (strict) rule and the ACM certificate are in the same stack and the same Terraform state. The function
code is a TypeScript file bundled by <code>NodejsFunction</code> (esbuild) and published as a CDK file asset.</p>
<ul><li><a href="/time">/time</a>: JSON, <code>Cache-Control: no-store</code></li>
<li><a href="/cached/time">/cached/time</a>: JSON, <code>Cache-Control: public, max-age=60</code></li></ul>`;

export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  const json = (cacheControl: string): HttpResult => ({
    statusCode: 200,
    headers: { 'content-type': 'application/json', 'cache-control': cacheControl },
    body: JSON.stringify({ now: new Date().toISOString(), requestId: event.requestContext.requestId }),
  });
  if (event.rawPath === '/time') return json('no-store');
  if (event.rawPath === '/cached/time') return json('public, max-age=60');
  return { statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: PAGE };
};
