import { Construct } from 'constructs';
import type { ConductorProps, IConductor } from './conductor';

/** No inference: the page picks one of its written lines at random. */
export class StaticConductor extends Construct implements IConductor {
  public readonly url = undefined;
  constructor(scope: Construct, id: string, _props: ConductorProps) { super(scope, id); }
}
