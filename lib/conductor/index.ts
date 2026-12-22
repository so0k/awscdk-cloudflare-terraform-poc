/** Who writes the live room's remarks: one interface, four implementations. The code each one runs is in ./runtime. */
export type { ConductorProps, IConductor } from './conductor';
export { BedrockConductor, type BedrockConductorProps } from './bedrock';
export { CloudflareConductor, type CloudflareConductorProps } from './cloudflare';
export { StaticConductor } from './static';
export { VercelConductor, type VercelConductorProps } from './vercel';

/** What `-c conductor=` takes. */
export type ConductorKind = 'cloudflare' | 'vercel' | 'bedrock' | 'static';
