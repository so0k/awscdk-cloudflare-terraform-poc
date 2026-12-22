/**
 * CfPoc: one aws-cdk stack, one Terraform state, three providers: Cloudflare in front of a site and an HTTP API on AWS.
 *
 *   aws-cdk-lib L2s  -> cdktn-io/awscc (through the bridge): NodejsFunction (esbuild bundle, published as a file
 *                       asset to the CDK bootstrap bucket by `cdk deploy`), HttpApi on a custom domain, and the
 *                       pages of ./site on S3 and CloudFront (./lib/static-site.ts)
 *   hashicorp/aws    -> the ACM certificate and its validation, in ./cloudflare-validated-certificate.ts (an ICertificate)
 *   cloudflare       -> the certificate's validation CNAME; here: proxied CNAME, per-host Full (strict), optional cache rule
 *
 * Settings: POC_HOSTNAME, CLOUDFLARE_ZONE_ID, STACK_PREFIX (see .env.example), or -c hostname=, -c zoneId=, -c stackPrefix=.
 * -c cacheRule=true adds the Cache Rule (needs the Cache Rules permission on the token).
 *
 * Conductor: the live room behind the site (./lib/room) and who writes its remarks (./lib/conductor), a stack of its own. CfPoc reads
 * the room's address from its state, so it is deployed first.
 * -c conductor=cloudflare | vercel | bedrock | static picks the implementation; deploying another replaces the last one.
 */
import { resolve } from 'node:path';
import * as cdk from 'aws-cdk-lib';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { AwsProvider } from '@cdktn/provider-aws/lib/provider';
import { CloudflareProvider } from '@cdktn/provider-cloudflare/lib/provider';
import { DnsRecord } from '@cdktn/provider-cloudflare/lib/dns-record';
import { Ruleset } from '@cdktn/provider-cloudflare/lib/ruleset';
import { CdktnSynthesisBackend, terraformStackFor } from '@cdktn/awscdk-backend';
import type { Construct } from 'constructs';
import { AnthropicProvider } from './.gen/providers/anthropic/provider';
import { Password } from './.gen/providers/random/password';
import { RandomProvider } from './.gen/providers/random/provider';
import { VercelProvider } from './.gen/providers/vercel/provider';
import { CloudflareValidatedCertificate } from './cloudflare-validated-certificate';
import { BedrockConductor, CloudflareConductor, StaticConductor, VercelConductor, type ConductorKind, type IConductor } from './lib/conductor';
import { LiveRoom } from './lib/room';
import { StaticSite } from './lib/static-site';

const app = new cdk.App({
  synthesisBackendBeta1: new CdktnSynthesisBackend({ region: 'us-east-1' }),
  context: { targetVersions: { terraform: '>=1.16.3', opentofu: '>=1.12.4' } },
});
const setting = (contextKey: string, envName: string): string => {
  const value = app.node.tryGetContext(contextKey) || process.env[envName];
  if (!value) throw new Error(`${envName} is not set: put it in .env (see .env.example) or pass -c ${contextKey}=<value>`);
  return String(value);
};
const HOST = setting('hostname', 'POC_HOSTNAME');
const ZONE_ID = setting('zoneId', 'CLOUDFLARE_ZONE_ID');
const P = setting('stackPrefix', 'STACK_PREFIX');
// The CDK CLI sets CDK_DEFAULT_ACCOUNT from the AWS credentials; the asset bucket name needs a concrete account
if (!process.env.CDK_DEFAULT_ACCOUNT) throw new Error('CDK_DEFAULT_ACCOUNT is not set: run with AWS credentials, or export the account id');

// ---- the live room, and its conductor: four implementations of one interface
const room = new cdk.Stack(app, 'Conductor', {
  stackName: `${P}-conductor`,
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
  tags: { 'cdktn-run': `${P}-conductor` },
});
// Every provider, always: removing the last conductor needs its provider too. Terraform starts only the ones in use.
const roomTf = terraformStackFor(room);
new CloudflareProvider(roomTf, 'cloudflare', {});
new VercelProvider(roomTf, 'vercel', {}); // VERCEL_API_TOKEN from the environment
new AnthropicProvider(roomTf, 'anthropic', { platform: 'bedrock', awsAccountId: process.env.CDK_DEFAULT_ACCOUNT, awsRegion: 'us-east-1' });
new RandomProvider(roomTf, 'random', {});
const sibling = (label: string) => HOST.replace(/^[^.]+/, label); // another direct subdomain of the zone
const conductorKey = new Password(roomTf, 'ConductorKey', { length: 40, special: false }).result;

const conductors: Record<ConductorKind, (scope: Construct, name: string, key: string) => IConductor> = {
  cloudflare: (scope, name, key) => new CloudflareConductor(scope, 'CloudflareConductor', {
    name, key, zoneId: ZONE_ID, hostname: process.env.CONDUCTOR_HOSTNAME || sibling('conductor'),
  }),
  vercel: (scope, name, key) => new VercelConductor(scope, 'VercelConductor', { name, key, outdir: resolve(app.outdir) }),
  bedrock: (scope, name, key) => new BedrockConductor(scope, 'BedrockConductor', { name, key }),
  static: (scope, name, key) => new StaticConductor(scope, 'StaticConductor', { name, key }),
};
const kind = String(app.node.tryGetContext('conductor') ?? 'cloudflare') as ConductorKind;
if (!Object.hasOwn(conductors, kind)) throw new Error(`conductor=${kind}: choose one of ${Object.keys(conductors).join(', ')}`);
const conductor = conductors[kind](room, room.stackName, conductorKey); // from here on only the interface is known
const address = conductor.url ?? 'static';
new ssm.StringParameter(room, 'Address', { parameterName: `/${room.stackName}/url`, stringValue: address });
new cdk.CfnOutput(room, 'Kind', { value: kind });
new cdk.CfnOutput(room, 'Url', { value: address });
const liveRoom = new LiveRoom(room, 'LiveRoom', { name: `${P}-room`, zoneId: ZONE_ID, hostname: process.env.ROOM_HOSTNAME || sibling('room'), conductor, conductorKey });

// ---- the site, its API and their address
const stack = new cdk.Stack(app, 'CfPoc', {
  stackName: P,
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
  tags: { 'cdktn-run': P },
});
const tf = terraformStackFor(stack); // the cdktn TerraformStack behind this aws-cdk Stack
new AwsProvider(tf, 'aws', { region: 'us-east-1', defaultTags: [{ tags: { 'cdktn-run': P } }] });
new CloudflareProvider(tf, 'cloudflare', {}); // CLOUDFLARE_API_TOKEN from the environment
// The bridge looks for the other stack's state under its id, the engine keeps it under its name
tf.addOverride('data.terraform_remote_state.Conductor.config.path', `../${room.stackName}/terraform.tfstate`);

// ---- aws-cdk L2s: a TypeScript Lambda behind an HTTP API on the custom domain
const fn = new NodejsFunction(stack, 'Handler', {
  functionName: `${P}-handler`,
  entry: `${__dirname}/handler.ts`,
  runtime: lambda.Runtime.NODEJS_22_X,
  logGroup: new logs.LogGroup(stack, 'HandlerLogs', {
    logGroupName: `/aws/lambda/${P}-handler`, retention: logs.RetentionDays.ONE_WEEK, removalPolicy: cdk.RemovalPolicy.DESTROY,
  }),
});
const certificate = new CloudflareValidatedCertificate(stack, 'Certificate', { domainName: HOST, zoneId: ZONE_ID });
const domain = new apigw.DomainName(stack, 'Domain', { domainName: HOST, certificate });
const api = new apigw.HttpApi(stack, 'Api', {
  apiName: `${P}-api`,
  defaultIntegration: new HttpLambdaIntegration('Lambda', fn), // one $default route: the handler routes by path
  defaultDomainMapping: { domainName: domain },
  disableExecuteApiEndpoint: true, // reachable only through the custom domain
});
// HttpApiProps has no `throttle` (only HttpStage does): one escape hatch line on the default stage's L1
(api.defaultStage!.node.defaultChild as apigw.CfnStage).defaultRouteSettings = { throttlingRateLimit: 10, throttlingBurstLimit: 20 };

// ---- the pages of ./site on S3 and CloudFront, with the live room and the API above behind the same name
const site = new StaticSite(stack, 'Site', {
  domainName: HOST, certificate, directory: `${__dirname}/site/dist`, noIndex: true,
  api: domain.regionalDomainName, apiPaths: ['/time', '/cached/*'], room: liveRoom,
});

// ---- cloudflare: proxied CNAME to the distribution (an aws-cdk token), per-host rules
new DnsRecord(tf, 'BridgeRecord', {
  zoneId: ZONE_ID, name: HOST, type: 'CNAME', content: site.distribution.distributionDomainName, ttl: 1, proxied: true, // ttl 1 = auto
  comment: `${P}: Cloudflare proxy -> CloudFront`,
});
new Ruleset(tf, 'SslStrictRule', {
  zoneId: ZONE_ID, kind: 'zone', phase: 'http_config_settings', name: `${P} config rules`,
  rules: [{
    ref: 'bridge_ssl_strict', description: `${P}: Full (strict) for ${HOST} only`, enabled: true,
    expression: `(http.host eq "${HOST}")`, action: 'set_config', actionParameters: { ssl: 'strict' },
  }],
});
if (String(app.node.tryGetContext('cacheRule')) === 'true') {
  new Ruleset(tf, 'CacheRule', {
    zoneId: ZONE_ID, kind: 'zone', phase: 'http_request_cache_settings', name: `${P} cache rules`,
    rules: [{
      ref: 'bridge_cached', description: `${P}: cache /cached/* on ${HOST}, edge TTL from the origin`, enabled: true,
      expression: `(http.host eq "${HOST}" and starts_with(http.request.uri.path, "/cached/"))`,
      action: 'set_cache_settings', actionParameters: { cache: true, edgeTtl: { mode: 'respect_origin' } },
    }],
  });
}

new cdk.CfnOutput(stack, 'Url', { value: `https://${HOST}/` });
new cdk.CfnOutput(stack, 'RegionalDomainName', { value: domain.regionalDomainName });
new cdk.CfnOutput(stack, 'ApiId', { value: api.apiId });

app.synth();
