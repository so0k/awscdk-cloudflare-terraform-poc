import type { Icon } from './icons';

/** The estate: what a mature cloud footprint holds, who owns it, and how often it changes. */
export type Provider = 'aws' | 'cloudflare' | 'datadog' | 'github' | 'anthropic';
export const PROVIDERS: Record<Provider, { name: string; color: string }> = {
  aws: { name: 'AWS', color: '#ff9d2e' },
  cloudflare: { name: 'Cloudflare', color: '#3fa9ff' },
  datadog: { name: 'Datadog', color: '#9a74ff' },
  github: { name: 'GitHub', color: '#dfe6ea' },
  anthropic: { name: 'Anthropic', color: '#ff7f86' },
};
export const TEAMS = ['Network', 'Platform', 'Product'];
export const LANES = ['Rarely', 'Sometimes', 'Frequently'];
export const GATES = ['Pull request', 'Plan', 'Security scan', 'Policy', 'AI review', 'Apply'];

export interface Block {
  id: string; label: string; provider: Provider; icon: Icon;
  /** Terraform address, as the state would show it. */
  address: string;
  /** Stop on the map: column (two per rate of change) and row. */
  at: [number, number];
  /** Where the name goes, when above is taken. */
  below?: boolean;
}
const b = (id: string, label: string, provider: Provider, icon: Icon, address: string, c: number, r: number, below = false): Block =>
  ({ id, label, provider, icon, address, at: [c, r], below });

/** Rows 0-1 belong to Network, 2-3 to Platform, 4-7 to Product. */
export const TEAM_ROWS: [number, number][] = [[0, 2], [2, 2], [4, 4]];
export const BLOCKS: Block[] = [
  b('zone', 'DNS zone', 'cloudflare', 'globe', 'cloudflare_zone.Main', 1, 0),
  b('waf', 'Firewall', 'cloudflare', 'shield', 'cloudflare_ruleset.Firewall', 3, 0),
  b('vpc', 'VPC', 'aws', 'net', 'awscc_ec2_vpc.Main', 0, 1),
  b('deploy', 'Deploy role', 'aws', 'key', 'awscc_iam_role.Deploy', 1, 2),
  b('bus', 'Event bus', 'aws', 'bus', 'awscc_events_event_bus.Main', 2, 2),
  b('integration', 'AWS link', 'datadog', 'link', 'datadog_integration_aws_account.Main', 3, 2),
  b('repo', 'Repository', 'github', 'repo', 'github_repository.Checkout', 0, 3),
  b('environment', 'Environment', 'github', 'layers', 'github_repository_environment.Preview', 2, 3, true),
  b('worker', 'Edge worker', 'cloudflare', 'bolt', 'cloudflare_workers_script.Shop', 5, 4),
  b('table', 'Orders table', 'aws', 'table', 'awscc_dynamodb_table.Orders', 3, 5),
  b('fn', 'Checkout', 'aws', 'fn', 'awscc_lambda_function.Checkout', 4, 5),
  b('monitor', 'Monitor', 'datadog', 'bell', 'datadog_monitor.CheckoutErrors', 4, 6, true),
  b('slo', 'Checkout SLO', 'datadog', 'target', 'datadog_service_level_objective.Checkout', 5, 6),
  b('agent', 'Claude agent', 'anthropic', 'bot', 'anthropic_beta_bedrock_agent.Support', 5, 7, true),
];

type Point = [number, number];
/** Producer, consumer, what crosses between them, the corners the route turns at, and where its name goes. */
export interface Edge { from: string; to: string; contract: string; via: Point[]; tag: Point; side?: boolean }
const e = (from: string, to: string, contract: string, via: Point[], tag: Point, side = false): Edge => ({ from, to, contract, via, tag, side });
export const EDGES: Edge[] = [
  e('zone', 'waf', 'zone', [], [2, 0]),
  e('zone', 'worker', 'zone', [[4.5, 0], [4.5, 4]], [4.5, 1.5], true),
  e('vpc', 'fn', 'IVpc', [[4, 1]], [1.2, 1]),
  e('repo', 'deploy', 'IPrincipal', [[0.5, 3], [0.5, 2]], [0.5, 2.5], true),
  e('repo', 'environment', 'repository', [], [1.2, 3]),
  e('bus', 'fn', 'IEventBus', [[2.5, 2], [2.5, 4], [4, 4]], [2.5, 3.5], true),
  e('table', 'fn', 'IGrantable', [], [3.5, 5]),
  e('table', 'agent', 'IGrantable', [[3, 7]], [3.7, 7]),
  e('fn', 'worker', 'URL', [[5, 5]], [4.6, 5]),
  e('fn', 'monitor', 'name', [], [4, 5.5], true),
  e('monitor', 'slo', 'monitor', [], [4.5, 6]),
];

const walk = (start: string, from: 'from' | 'to', to: 'from' | 'to') => {
  const seen = new Set([start]);
  const visit = (id: string) => EDGES.forEach((x) => { if (x[from] === id && !seen.has(x[to])) { seen.add(x[to]); visit(x[to]); } });
  visit(start);
  return seen;
};
/** What a change to this block can reach. */
export const reaches = (id: string) => walk(id, 'from', 'to');
/** What this block needs, which is what `-target` includes. */
export const needs = (id: string) => walk(id, 'to', 'from');

export const SCENARIOS = [
  { id: 'table', label: 'Change the orders table' },
  { id: 'repo', label: 'Start a new repository' },
  { id: 'vpc', label: 'Change the network' },
];

export const COMMANDS = [
  { run: 'tofu plan', says: 'One plan sees every provider.', lit: () => new Set(BLOCKS.map((x) => x.id)), source: null },
  { run: 'tofu plan \\\n  -target=datadog_service_level_objective.Checkout', says: 'The target, and everything it needs, across two providers.', lit: () => needs('slo'), source: 'slo' },
  { run: "tofu state list | grep '^github_'", says: 'Your repositories, in the same state as the infrastructure they ship.', lit: () => new Set(BLOCKS.filter((x) => x.provider === 'github').map((x) => x.id)), source: null },
  { run: 'stategraph states instances blast-radius … \\\n  "awscc_lambda_function.Checkout"', says: 'Everything this change could reach.', lit: () => reaches('fn'), source: 'fn', link: 'https://stategraph.com/docs/infrastructure-as-a-database/query/blast-radius' },
];
