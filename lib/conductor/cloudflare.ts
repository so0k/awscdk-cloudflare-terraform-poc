import { Construct } from 'constructs';
import { DataCloudflareZone } from '@cdktn/provider-cloudflare/lib/data-cloudflare-zone';
import { WorkersCustomDomain } from '@cdktn/provider-cloudflare/lib/workers-custom-domain';
import { WorkersScript } from '@cdktn/provider-cloudflare/lib/workers-script';
import { bundle } from '../bundle';
import type { ConductorProps, IConductor } from './conductor';

export interface CloudflareConductorProps extends ConductorProps {
  readonly zoneId: string;
  /** A direct subdomain of the zone, not in use yet. */
  readonly hostname: string;
  /** A Workers AI text model. */
  readonly model?: string;
}

/** A Worker that asks Workers AI. No keys: the model is a binding. */
export class CloudflareConductor extends Construct implements IConductor {
  public readonly url: string;
  constructor(scope: Construct, id: string, props: CloudflareConductorProps) {
    super(scope, id);
    const accountId = new DataCloudflareZone(this, 'Zone', { zoneId: props.zoneId }).account.id;
    const script = new WorkersScript(this, 'Worker', {
      accountId, scriptName: props.name, mainModule: 'worker.js', compatibilityDate: '2026-12-01',
      content: bundle(`${__dirname}/runtime/worker.ts`, { format: 'esm', platform: 'browser' }).code,
      bindings: [
        { type: 'ai', name: 'AI' },
        { type: 'secret_text', name: 'KEY', text: props.key },
        { type: 'plain_text', name: 'MODEL', text: props.model ?? '@cf/openai/gpt-oss-120b' },
        // Whatever goes wrong: at most 30 remarks a minute from each Cloudflare location
        { type: 'ratelimit', name: 'LIMIT', namespaceId: '7301', simple: { limit: 30, period: 60 } },
      ],
    });
    new WorkersCustomDomain(this, 'Domain', { accountId, zoneId: props.zoneId, hostname: props.hostname, service: script.scriptName });
    this.url = `https://${props.hostname}/`;
  }
}
