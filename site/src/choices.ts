/** What people can connect. Taken from providers seen next to AWS in public infrastructure code. */
export const CHOICES = ['Cloudflare', 'GitHub', 'Datadog', 'Anthropic', 'Neon', 'Snowflake', 'Stripe', 'Something else'] as const;
export type Choice = (typeof CHOICES)[number];
/** The line each choice travels on. */
export const LINE_COLOR: Record<Choice, string> = {
  Cloudflare: '#3fa9ff', GitHub: '#dfe6ea', Datadog: '#9a74ff', Anthropic: '#ff7f86',
  Neon: '#b6ee4e', Snowflake: '#74dbf2', Stripe: '#7288ff', 'Something else': '#f5cf57',
};
