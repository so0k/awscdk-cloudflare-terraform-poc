import { LABS_URL, SOURCE_URL } from './story';

export function Header() {
  return (
    <header>
      <a className="brand" href="https://cdktn.io">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#16a34a" />
          <polygon points="12,5 18,8.5 18,15.5 12,19 6,15.5 6,8.5" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
        </svg>
        CDK Terrain
      </a>
      <span className="poc">Proof of concept</span>
    </header>
  );
}

export function Rail({ names, active }: { names: { id: string; rail: string }[]; active: number }) {
  return (
    <nav aria-label="Chapters">
      {names.map((c, i) => <a key={c.id} href={`#${c.id}`} aria-current={i === active ? 'step' : undefined}><span>{c.rail}</span></a>)}
      <i aria-hidden="true" />
    </nav>
  );
}

export function Footer() {
  return (
    <footer>
      <p>CDKTF was archived on December 10, 2025. The community kept building.</p>
      <ul>
        <li><a href={LABS_URL}>How the bridge works</a></li>
        <li><a href={SOURCE_URL}>Source of this demo</a></li>
        <li>AWS CDK RFC <small>draft, not yet public</small></li>
      </ul>
      <p className="note">Remember the AWS Adapter for CDKTF? <a href="/not-the-adapter.html">This is a different approach.</a></p>
    </footer>
  );
}
