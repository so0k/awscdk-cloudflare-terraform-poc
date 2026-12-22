import type { Provider } from './data';
import type { Icon } from './icons';

/**
 * One call, many implementations. `adds` is what the call added when each case was synthesized through the bridge
 * (22 December 2026); `brings` is what the other provider contributes. Resource types only, names left out.
 */
export interface Port {
  iface: string; question: string; call: string; receiver: string; icon: Icon;
  targets: { name: string; what: string; provider: Provider; icon: Icon; expr: string; brings?: string[]; adds: string[] }[];
}
export const PORTS: Port[] = [
  {
    iface: 'IPrincipal', question: 'Who may act in your account?', call: "new Role(this, 'Access', { assumedBy: who })", receiver: 'Role', icon: 'key',
    targets: [
      { name: 'GitHub repository', what: 'deploys with no stored keys', provider: 'github', icon: 'repo', expr: "const who = new GitHubPrincipal(repo)", brings: ['github_repository', 'awscc_iam_oidc_provider'], adds: ['awscc_iam_role'] },
      { name: 'Datadog', what: 'trusted by the ID it issued', provider: 'datadog', icon: 'pulse', expr: "const who = new DatadogPrincipal(integration)", brings: ['datadog_integration_aws_account'], adds: ['awscc_iam_role'] },
      { name: 'ECS task', what: 'an AWS service', provider: 'aws', icon: 'box', expr: "const who = new ServicePrincipal('ecs-tasks.amazonaws.com')", adds: ['awscc_iam_role'] },
      { name: 'Another account', what: 'a partner or another team', provider: 'aws', icon: 'person', expr: "const who = new AccountPrincipal('444455556666')", adds: ['awscc_iam_role'] },
    ],
  },
  {
    iface: 'IGrantable', question: 'Who may use this bucket?', call: 'logs.grantReadWrite(who)', receiver: 'Logs bucket', icon: 'bucket',
    targets: [
      { name: 'Function', what: 'a policy on its role', provider: 'aws', icon: 'fn', expr: "const who = new Function(this, 'Worker', { … })", adds: ['awscc_iam_role_policy'] },
      { name: 'State machine', what: 'a policy on its role', provider: 'aws', icon: 'steps', expr: "const who = new StateMachine(this, 'Orders', { … })", adds: ['awscc_iam_role_policy'] },
      { name: 'Datadog', what: 'a policy on the role it assumes', provider: 'datadog', icon: 'pulse', expr: "const who = new Datadog(this, 'Datadog')", brings: ['datadog_integration_aws_account', 'awscc_iam_role'], adds: ['awscc_iam_role_policy'] },
      { name: 'Claude agent', what: 'a policy on the role it runs as', provider: 'anthropic', icon: 'bot', expr: "const who = new ClaudeAgent(this, 'Support')", brings: ['anthropic_beta_bedrock_agent', 'awscc_iam_role'], adds: ['awscc_iam_role_policy'] },
      { name: 'Role elsewhere', what: 'the bucket gets the policy', provider: 'aws', icon: 'key', expr: "const who = new ArnPrincipal('arn:aws:iam::444455556666:role/Ops')", adds: ['awscc_s3_bucket_policy'] },
    ],
  },
  {
    iface: 'IConnectable', question: 'Who may reach the database?', call: 'database.connections.allowDefaultPortFrom(who)', receiver: 'Database', icon: 'table',
    targets: [
      { name: 'Fargate service', what: 'from its security group', provider: 'aws', icon: 'box', expr: "const who = new FargateService(this, 'Shop', { … })", adds: ['awscc_ec2_security_group_ingress'] },
      { name: 'Function', what: 'same call, different compute', provider: 'aws', icon: 'fn', expr: "const who = new Function(this, 'Worker', { vpc })", adds: ['awscc_ec2_security_group_ingress'] },
      { name: 'IP range', what: 'no security group at all', provider: 'aws', icon: 'lines', expr: "const who = Peer.ipv4('10.0.0.0/16')", adds: ['awscc_ec2_security_group_ingress'] },
    ],
  },
  {
    iface: 'IRuleTarget', question: 'Who hears about a patched system?', call: 'systemPatched.addTarget(who)', receiver: 'System patched', icon: 'bus',
    targets: [
      { name: 'Queue', what: 'gets a queue policy', provider: 'aws', icon: 'queue', expr: 'const who = new SqsQueue(queue)', adds: ['awscc_sqs_queue_inline_policy'] },
      { name: 'Function', what: 'gets an invoke permission', provider: 'aws', icon: 'fn', expr: 'const who = new LambdaFunction(worker)', adds: ['awscc_lambda_permission'] },
      { name: 'GitHub workflow', what: 'starts a run in a repository', provider: 'github', icon: 'repo', expr: 'const who = new GitHubDispatch(repo)', brings: ['github_repository', 'awscc_events_connection', 'awscc_events_api_destination'], adds: ['awscc_iam_role', 'awscc_iam_role_policy'] },
    ],
  },
];
