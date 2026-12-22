import { useEffect, useMemo, useState } from 'react';
import { Footer, Header, Rail } from '../Chrome';
import { LiveRoom } from '../LiveRoom';
import { trackScroll } from '../scroll';
import { LABS_URL, SUBLINES } from '../story';
import { BLOCKS, COMMANDS, PROVIDERS, reaches, SCENARIOS } from './data';
import { PORTS } from './ports';
import { Map, type View } from './Map';

const CHAPTERS = [
  { id: 'top', rail: 'Landing zone' }, { id: 'ports', rail: 'Ports' }, { id: 'graph', rail: 'Scope of change' },
  { id: 'state', rail: 'One engine' }, { id: 'option', rail: 'Pluggable' }, { id: 'live', rail: 'Your turn' },
];
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export function App() {
  const [chapter, setChapter] = useState(0);
  const [picked, setPicked] = useState<string | null>('table');
  const [command, setCommand] = useState<number | null>(1);
  const [split, setSplit] = useState(false);
  const [port, setPort] = useState(0);
  const [target, setTarget] = useState(0);
  const [option, setOption] = useState(true);
  useEffect(() => trackScroll(setChapter), []);

  const view = useMemo<View>(() => {
    const base = { chapter, split, port, target, option, lit: null, source: null };
    if (chapter === 2 && picked) return { ...base, lit: reaches(picked), source: picked };
    if (chapter >= 3 && command !== null) return { ...base, lit: COMMANDS[command].lit(), source: COMMANDS[command].source };
    return base;
  }, [chapter, picked, command, split, port, target, option]);

  const p = PORTS[port], t = p.targets[target];
  const block = BLOCKS.find((b) => b.id === picked);
  const touched = picked ? [...new Set(BLOCKS.filter((b) => reaches(picked).has(b.id)).map((b) => PROVIDERS[b.provider].name))] : [];
  const subline = Number(new URLSearchParams(location.search).get('subline') ?? 4);

  return (
    <>
      <div className="stage">
        <Map view={view} onPick={(id) => setPicked((was) => (was === id ? null : id))} onTarget={setTarget} onPort={(i) => { setPort(i); setTarget(0); document.getElementById('ports')!.scrollIntoView({ block: 'center' }); }} />
        <div className="scrim" style={{ opacity: chapter === 0 || chapter === 2 ? 0 : 1 }} />
      </div>
      <Header />
      <Rail names={CHAPTERS} active={chapter} />
      <ul className="legend" style={{ opacity: [0, 2, 3].includes(chapter) ? 1 : 0 }} aria-label="Providers">{Object.values(PROVIDERS).map((x) => <li key={x.name}><i style={{ background: x.color }} />{x.name}</li>)}</ul>
      <main>
        <section id="top" data-chapter className="hero"><div className="copy">
          <h1><span>Your AWS CDK app. </span><span>Now on Terraform and OpenTofu.</span></h1>
          <p>{SUBLINES[subline] ?? SUBLINES[4]}</p>
        </div></section>

        <section id="ports" data-chapter><div className="copy">
          <h2>Program to the contract.</h2>
          <div className="pick" role="tablist" aria-label="Interface">{PORTS.map((x, i) => <button key={x.iface} role="tab" aria-selected={i === port} onClick={() => { setPort(i); setTarget(0); }}>{x.iface}</button>)}</div>
          <p>{p.question}</p>
          <div className="targets" role="radiogroup" aria-label={p.question}>{p.targets.map((x, i) => (
            <button key={x.name} role="radio" aria-checked={i === target} onClick={() => setTarget(i)}><i style={{ background: PROVIDERS[x.provider].color }} />{x.name}<small>{x.what}</small></button>
          ))}</div>
          <figure className="code"><figcaption>app.ts</figcaption><pre><code><span>{t.expr}</span><span className="tf">{p.call}</span></code></pre></figure>
          <p className="adds">{t.brings && <>{list(t.brings.map((x) => x))} on one side. </>}The call writes <b>{list(t.adds)}</b>.</p>
        </div></section>

        <section id="graph" data-chapter className="wide"><div className="copy">
          <h2>See how far a change goes.</h2>
          <div className="pick">{SCENARIOS.map((s) => <button key={s.id} aria-pressed={picked === s.id} onClick={() => setPicked(s.id)}>{s.label}</button>)}</div>
          <p aria-live="polite">{block ? <>Reaches {list(touched)}. <code>{block.address}</code></> : 'Pick any stop.'}</p>
        </div></section>

        <section id="state" data-chapter><div className="copy">
          <h2>One engine has the whole picture.</h2>
          <div className="commands">{COMMANDS.map((c, i) => <button key={c.run} aria-pressed={command === i} onClick={() => { setCommand(i); setSplit(false); }}><span>$</span> {c.run}</button>)}</div>
          <p aria-live="polite">{split ? 'Split it by team if you prefer. It is still one engine.' : command !== null ? COMMANDS[command].says : 'Every resource, every provider, one state.'}
            {command !== null && COMMANDS[command].link && <> <a href={COMMANDS[command].link}>Stategraph</a></>}</p>
          <button className="quiet" aria-pressed={split} onClick={() => { setSplit(!split); setCommand(null); }}>{split ? 'Show one state' : 'Split by team'}</button>
        </div></section>

        <section id="option" data-chapter><div className="copy">
          <h2>A pluggable interface.</h2>
          <figure className={`code${option ? '' : ' out'}`}><figcaption>app.ts</figcaption><pre><code><span>{'const app = new cdk.App({'}</span><span className="tf">{'  synthesisBackendBeta1: new CdktnSynthesisBackend(),'}</span><span>{'});'}</span></code></pre></figure>
          <p>One option plugs in Terraform or OpenTofu. Leave it out, and <code>cdk deploy</code> goes to CloudFormation, just as it does today.</p>
          <button className="quiet" aria-pressed={!option} onClick={() => setOption(!option)}>{option ? 'Unplug it' : 'Plug it back in'}</button>
          <a className="link" href={LABS_URL}>How the bridge works</a>
        </div></section>

        <section id="live" data-chapter><div className="copy">
          <h2>What will you connect to AWS?</h2>
          <p>Scan to send yours through the pipeline.</p>
          <LiveRoom />
        </div></section>
      </main>
      <Footer />
    </>
  );
}
