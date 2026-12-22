import type { Choice } from '../choices';

/** What the conductor says without a model, and when one does not answer. */
export const QUIPS: Record<Choice, string[]> = {
  Cloudflare: ['An orange cloud for your orange cloud.', 'Because it is always DNS.', 'The edge called. It would like an origin.'],
  GitHub: ['No stored keys. Your security team just smiled.', 'Someone has to host the YAML.', 'Merged on a Friday. Bold.'],
  Datadog: ['Now you can watch the thing you just built.', 'If a Lambda fails and nobody graphs it, did it fail?', 'A dashboard for the dashboards. Naturally.'],
  Anthropic: ['An agent with an IAM role. Least privilege, most opinions.', 'It asked nicely for read access. It got read access.', 'It read the docs. All of them.'],
  Neon: ['Postgres that naps between requests. Same.', 'A branch for your database. Git was right all along.', 'Scales to zero. So does my motivation on Mondays.'],
  Snowflake: ['The data was in S3 the whole time.', 'Every flake is unique. Every dashboard says revenue.', 'Someone in finance asked for one small report.'],
  Stripe: ['Finally, a webhook that pays for itself.', 'The architecture diagram now has a money arrow.', 'Idempotency keys: because twice is a refund.'],
  'Something else': ['Mystery cargo. The plan will tell us.', 'There is a provider for that. There is always a provider.', 'Bold. The policy gate would like a word.'],
};

export const written = (choice: Choice, last: string): string => {
  const fresh = QUIPS[choice].filter((x) => x !== last);
  return fresh[Math.floor(Math.random() * fresh.length)];
};
