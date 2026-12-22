import * as cdk from 'aws-cdk-lib';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { toCdk } from '@cdktn/awscdk-backend';
import { Construct } from 'constructs';
import { BetaBedrockAgent } from '../../.gen/providers/anthropic/beta-bedrock-agent';
import type { ConductorProps, IConductor } from './conductor';
import { SYSTEM } from './runtime/persona';

export interface BedrockConductorProps extends ConductorProps {
  /** A Bedrock inference profile. */
  readonly model?: string;
}

/**
 * A Claude managed agent on Bedrock, asked by a function. The agent has no tools, so its sessions name the
 * self-hosted environment and nothing is started in the account. Deploy with a role: AWS refuses this API to IAM users.
 */
export class BedrockConductor extends Construct implements IConductor, iam.IGrantable {
  public readonly url: string;
  /** What the agent itself may do. */
  public readonly grantPrincipal: iam.IPrincipal;
  constructor(scope: Construct, id: string, props: BedrockConductorProps) {
    super(scope, id);
    const { account, region, partition } = cdk.Stack.of(this);
    const project = `arn:${partition}:bedrock:${region}:${account}:project/default`;
    const model = props.model ?? 'us.anthropic.claude-haiku-5-5';

    const role = new iam.Role(this, 'AgentRole', {
      assumedBy: new iam.ServicePrincipal('bedrock.amazonaws.com', { conditions: {
        StringEquals: { 'aws:SourceAccount': account },
        ArnLike: { 'aws:SourceArn': `arn:${partition}:bedrock:${region}:${account}:project/*/anthropic-session/*` },
      } }),
    });
    cdk.Tags.of(role).add('ManagedAgentsExecutionRole', 'enabled'); // the service assumes only roles with this tag
    role.addToPolicy(new iam.PolicyStatement({
      actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
      resources: [`arn:${partition}:bedrock:${region}:${account}:inference-profile/${model}`, `arn:${partition}:bedrock:*::foundation-model/anthropic.*`, project],
    }));
    this.grantPrincipal = role;

    const agent = new BetaBedrockAgent(this, 'Agent', {
      name: props.name,
      model: { id: model },
      systemAttribute: SYSTEM,
      executionIdentity: { awsRole: { roleArn: role.roleArn } },
      deletionProtection: false, // so another conductor can take over
    });

    const fn = new NodejsFunction(this, 'Ask', {
      entry: `${__dirname}/runtime/bedrock.ts`, runtime: lambda.Runtime.NODEJS_22_X, timeout: cdk.Duration.seconds(25),
      environment: { KEY: toCdk.string(props.key), AGENT_ID: toCdk.string(agent.id), ENVIRONMENT_ID: `${project}/anthropic-self-hosted` },
    });
    fn.addToRolePolicy(new iam.PolicyStatement({
      actions: ['bedrock:CreateAnthropicSession', 'bedrock:GetAnthropicSession', 'bedrock:ListAnthropicSessionEvents', 'bedrock:DeleteAnthropicSession'],
      resources: [project, `${project}/*`],
    }));
    const api = new apigw.HttpApi(this, 'Api', { apiName: props.name, defaultIntegration: new HttpLambdaIntegration('Lambda', fn) });
    (api.defaultStage!.node.defaultChild as apigw.CfnStage).defaultRouteSettings = { throttlingRateLimit: 1, throttlingBurstLimit: 5 };
    this.url = `${api.apiEndpoint}/`;
  }
}
