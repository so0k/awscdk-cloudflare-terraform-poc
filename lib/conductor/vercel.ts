import { mkdirSync, writeFileSync } from 'node:fs';
import { Construct } from 'constructs';
import { DataVercelProjectDirectory } from '../../.gen/providers/vercel/data-vercel-project-directory';
import { Deployment } from '../../.gen/providers/vercel/deployment';
import { Project } from '../../.gen/providers/vercel/project';
import { bundle } from '../bundle';
import type { ConductorProps, IConductor } from './conductor';

export interface VercelConductorProps extends ConductorProps {
  /** Where to write the files to upload. */
  readonly outdir: string;
  /** A model of Vercel's AI Gateway. */
  readonly model?: string;
}

/** A Vercel Function that asks Vercel's AI Gateway. No keys: the project's own identity token signs the request. */
export class VercelConductor extends Construct implements IConductor {
  public readonly url: string;
  constructor(scope: Construct, id: string, props: VercelConductorProps) {
    super(scope, id);
    const path = `${props.outdir}/vercel-conductor`;
    mkdirSync(`${path}/api`, { recursive: true });
    writeFileSync(`${path}/package.json`, '{ "type": "module" }\n');
    writeFileSync(`${path}/api/quip.js`, bundle(`${__dirname}/runtime/vercel.ts`, { format: 'esm', platform: 'node' }).code);

    const files = new DataVercelProjectDirectory(this, 'Files', { path });
    const project = new Project(this, 'Project', {
      name: props.name,
      vercelAuthentication: { deploymentType: 'none' }, // the room has no Vercel login
    });
    const deployment = new Deployment(this, 'Deployment', {
      projectId: project.id, files: files.files as unknown as Record<string, string>, pathPrefix: path, production: true, deleteOnDestroy: true,
      environment: { MODEL: props.model ?? 'anthropic/claude-haiku-5.5', KEY: props.key },
    });
    this.url = `https://${deployment.url}/api/quip`;
  }
}
