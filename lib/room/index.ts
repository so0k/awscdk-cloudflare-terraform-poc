import * as cdk from 'aws-cdk-lib';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { toCdk } from '@cdktn/awscdk-backend';
import { DataCloudflareZone } from '@cdktn/provider-cloudflare/lib/data-cloudflare-zone';
import { WorkersCustomDomain } from '@cdktn/provider-cloudflare/lib/workers-custom-domain';
import { WorkersScript } from '@cdktn/provider-cloudflare/lib/workers-script';
import { Construct } from 'constructs';
import { Password } from '../../.gen/providers/random/password';
import { bundle } from '../bundle';
import type { IConductor } from '../conductor';

export interface LiveRoomProps {
  readonly name: string;
  readonly zoneId: string;
  /** Where screens listen and EventBridge delivers: a direct subdomain of the zone, not in use yet. */
  readonly hostname: string;
  readonly conductor: IConductor;
  /** The key the conductor was given. */
  readonly conductorKey: string;
}

/** Phone -> API Gateway -> Lambda (one send every 1.5 s, kept in DynamoDB) -> EventBridge -> Durable Object -> every screen. */
export class LiveRoom extends Construct {
  /** `POST /api/rooms/{code}/phones` and `/crossings`. */
  public readonly api: apigw.HttpApi;
  /** `GET /api/rooms/{code}/events`. */
  public readonly eventsHostname: string;
  constructor(scope: Construct, id: string, props: LiveRoomProps) {
    super(scope, id);
    const { zoneId, hostname, name } = props;
    const key = new Password(this, 'Key', { length: 40, special: false });

    const accountId = new DataCloudflareZone(this, 'Zone', { zoneId }).account.id;
    const script = new WorkersScript(this, 'Worker', {
      accountId, scriptName: name, mainModule: 'worker.js', compatibilityDate: '2026-12-01',
      content: bundle(`${__dirname}/runtime/worker.ts`, { format: 'esm', platform: 'browser' }).code,
      migrations: { newTag: 'v1', newSqliteClasses: ['Room'] },
      bindings: [
        { type: 'durable_object_namespace', name: 'ROOM', className: 'Room' },
        { type: 'secret_text', name: 'KEY', text: key.result },
        { type: 'plain_text', name: 'CONDUCTOR_URL', text: props.conductor.url ?? 'static' },
        { type: 'secret_text', name: 'CONDUCTOR_KEY', text: props.conductorKey },
      ],
    });
    const domain = new WorkersCustomDomain(this, 'Domain', { accountId, zoneId, hostname, service: script.scriptName });
    this.eventsHostname = hostname;

    const bus = new events.EventBus(this, 'Bus', { eventBusName: name });
    const worker = new events.ApiDestination(this, 'Screens', {
      endpoint: `https://${toCdk.string(domain.hostname)}/crossings`, httpMethod: events.HttpMethod.POST, rateLimitPerSecond: 300,
      connection: new events.Connection(this, 'Connection', {
        authorization: events.Authorization.apiKey('x-room-key', cdk.SecretValue.unsafePlainText(toCdk.string(key.result))),
      }),
    });
    new events.Rule(this, 'Crossings', {
      eventBus: bus, eventPattern: { source: ['live-room'], detailType: ['Crossing'] },
      targets: [new targets.ApiDestination(worker, {
        event: events.RuleTargetInput.fromEventPath('$.detail'), retryAttempts: 2, maxEventAge: cdk.Duration.minutes(1), // a late train helps nobody
      })],
    });

    const phones = new dynamodb.Table(this, 'Phones', {
      partitionKey: { name: 'phone', type: dynamodb.AttributeType.STRING }, billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'expires', removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    const fn = new NodejsFunction(this, 'Api', {
      entry: `${__dirname}/runtime/api.ts`, runtime: lambda.Runtime.NODEJS_22_X, memorySize: 512, timeout: cdk.Duration.seconds(10),
      environment: { TABLE: phones.tableName, BUS: bus.eventBusName },
    });
    phones.grantWriteData(fn);
    bus.grantPutEventsTo(fn);

    this.api = new apigw.HttpApi(this, 'Http', { apiName: name });
    const integration = new HttpLambdaIntegration('Lambda', fn);
    for (const what of ['phones', 'crossings']) this.api.addRoutes({ path: `/api/rooms/{code}/${what}`, methods: [apigw.HttpMethod.POST], integration });
    // All rooms together: 50 a second, with space for a whole audience tapping at once
    (this.api.defaultStage!.node.defaultChild as apigw.CfnStage).defaultRouteSettings = { throttlingRateLimit: 50, throttlingBurstLimit: 300 };
  }
}
