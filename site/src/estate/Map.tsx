import { useEffect, useRef, useState } from 'react';
import { CHOICES, LINE_COLOR, type Choice } from '../choices';
import { between, Check, fade, Fills, fit, Glass, MINT, place, reduced, route, smooth, useScrollFrames, type Box, type Point } from '../metro';
import { onConductor, onCrossing } from '../room';
import { BLOCKS, EDGES, GATES, LANES, PROVIDERS, TEAM_ROWS, TEAMS, type Block, type Edge, type Provider } from './data';
import { Glyph, type Icon } from './icons';
import { PORTS } from './ports';
import { written } from './written';

export interface View { chapter: number; lit: Set<string> | null; source: string | null; split: boolean; port: number; target: number; option: boolean }

const CW = 162, RH = 68, HEAD = 34, ZW = 6 * CW, ZH = HEAD + 8 * RH + 12;
const at = ([c, r]: Point): Point => [CW * (c + 0.5), HEAD + RH * (r + 0.5)];
/** Moves between two rows around column c, at 45 degrees where it turns. */
const shaft = (c: number, r0: number, r1: number): Point[] => {
  const s = Math.sign(r1 - r0) * 0.6, w = 0.6 * RH / CW;
  return Math.abs(r1 - r0) < 1.5 ? [[c - RH / CW / 2, r0], [c + RH / CW / 2, r1]] : [[c - w, r0], [c, r0 + s], [c, r1 - s], [c + w, r1]];
};

/* Each provider's line, in stops and corners, then down through the pipeline. */
const LINES: [Provider, Point[]][] = [
  ['github', [[0, 3], [5.6, 3]]],
  ['cloudflare', [[1, 0], ...shaft(4.5, 0, 4), [5.6, 4]]],
  ['aws', [[0, 1], ...shaft(0.5, 1, 2), ...shaft(2.5, 2, 5), [5.6, 5]]],
  ['datadog', [[3, 2], ...shaft(3.5, 2, 6), [5.6, 6]]],
  ['anthropic', [[5, 7], [5.6, 7]]],
];
const GX = ZW + 270, GW = 260, GATE_H = 54, GATE_Y = (i: number) => 84 + i * 92;
const MW = GX + GW / 2;
const linePath = ([, points]: (typeof LINES)[number], i: number) => {
  const x = ZW + 50 + i * 13, y = -34 + i * 13, down = GX + 106 - i * 13;
  return route([...points.map(at), [x, at(points.at(-1)!)[1]], [x, y], [down, y], [down, GATE_Y(5)]], 20);
};
const edgePath = (e: Edge) => route([BLOCKS.find((b) => b.id === e.from)!.at, ...e.via, BLOCKS.find((b) => b.id === e.to)!.at].map(at), 24);

/** Where each contract sits on the map: the interchange the port view opens from. */
const INTERCHANGES: { at: Point; rows: Point; label: Point; end?: boolean }[] = [
  { at: [1, 2.5], rows: [2, 3], label: [-26, 5], end: true }, { at: [3.5, 5], rows: [5, 5], label: [-24, 29], end: true },
  { at: [4.5, 5], rows: [5, 5], label: [-14, -28] }, { at: [2, 2.5], rows: [2, 3], label: [-26, 5], end: true },
];

/* The camera: which part of a drawing to fit into which part of the window. */
const REGION = {
  below: (w: number, h: number): Box => { const m = Math.min(80, Math.max(20, w * 0.05)); const top = w < 800 ? 300 : Math.max(230, h * 0.27); return [m, top, w * 0.955 - m, h - top - 64]; },
  right: (w: number, h: number): Box => { const l = Math.min(80, Math.max(20, w * 0.05)) + 545; return [l, h * 0.13, w * 0.945 - l, h * 0.74]; },
  top: (w: number, h: number): Box => [16, 76, w - 32, h * 0.4],
};
const FULL: Box = [0, -40, MW + 20, ZH + 62];
const ZONE: Box = [-14, -44, ZW + 28, ZH + 58];
const DAY: Box = [CW * 2.95, 170, CW * 3.1, 440];
const PORT_BOX: Box = [0, 0, 800, 560], OPTION_BOX: Box = [0, 0, 760, 420], LIVE_BOX: Box = [0, 0, 880, 708];

/** The interchange as the port view shows it. Every contract gets the same one. */
const PORT_HUB: Point = [392, 280], HUB: Box = [368, 202, 48, 156], TERRAFORM_CARD: Box = [500, 278, 260, 84];
const middle = (b: Box): Point => [b[0] + b[2] / 2, b[1] + b[3] / 2];

/**
 * One continuous camera. It zooms into an interchange until that opens as the port view, comes back out to the map,
 * closes in on the state, and then the state shrinks into the Terraform card of the switch.
 */
function useCamera(portIndex: number) {
  const map = useRef<SVGGElement>(null), port = useRef<SVGGElement>(null), option = useRef<SVGGElement>(null), live = useRef<SVGGElement>(null);
  const hubBox = useRef<SVGRectElement>(null), hubName = useRef<SVGTextElement>(null);
  const layers = { hub: useRef<SVGGElement>(null), map: useRef<SVGGElement>(null), port: useRef<SVGGElement>(null), option: useRef<SVGGElement>(null), live: useRef<SVGGElement>(null) };
  useScrollFrames((now, w, h) => {
    const small = w < 800, region = REGION[small ? 'top' : 'right'](w, h);
    const i = Math.min(Math.floor(now), 5), e = smooth(now - i, 0.35, 0.92);
    const portFit = fit(PORT_BOX, region), optionFit = fit(OPTION_BOX, region), hub = at(INTERCHANGES[portIndex].at);
    const card: Box = [optionFit.x + TERRAFORM_CARD[0] * optionFit.k, optionFit.y + TERRAFORM_CARD[1] * optionFit.k, TERRAFORM_CARD[2] * optionFit.k, TERRAFORM_CARD[3] * optionFit.k];
    const near = 2.4;
    const stops = [
      fit(small ? DAY : FULL, REGION.below(w, h), 1.35, !small),
      { k: near, x: portFit.x + PORT_HUB[0] * portFit.k - hub[0] * near, y: portFit.y + PORT_HUB[1] * portFit.k - hub[1] * near },
      fit(small ? DAY : FULL, small ? region : REGION.below(w, h), 1.35, !small),
      fit(small ? DAY : ZONE, region), fit(ZONE, card), fit(ZONE, card),
    ];
    const cam = between(stops[i], stops[Math.min(i + 1, 5)], e, i < 2 ? hub : middle(ZONE));
    place(map.current, cam);
    place(port.current, portFit);
    /*
     * The interchange is the one thing that stays: the map clears around it, it takes its place in the port view, and
     * only then do the lines grow out of it. Going back runs the same film the other way.
     */
    const open = [e, 1 - e, 0, 0, 0, 0][i], [r0, r1] = INTERCHANGES[portIndex].rows, label = INTERCHANGES[portIndex].label;
    const onMap: Box = [cam.x + (hub[0] - 18) * cam.k, cam.y + (at([0, r0])[1] - 20) * cam.k, 36 * cam.k, (at([0, r1])[1] - at([0, r0])[1] + 40) * cam.k];
    const inPort: Box = [portFit.x + HUB[0] * portFit.k, portFit.y + HUB[1] * portFit.k, HUB[2] * portFit.k, HUB[3] * portFit.k];
    const s = smooth(open, 0.5, 0.88), mix = (a: number, b: number) => a + (b - a) * s, box = onMap.map((v, n) => mix(v, inPort[n]));
    const rect = hubBox.current, name = hubName.current;
    if (rect && name) {
      (['x', 'y', 'width', 'height'] as const).forEach((key, n) => rect.setAttribute(key, String(box[n])));
      rect.setAttribute('rx', String(Math.min(box[2], box[3]) / 2)); rect.setAttribute('stroke-width', String(mix(3 * cam.k, 4 * portFit.k))); rect.setAttribute('fill-opacity', String(smooth(open, 0.3, 0.55)));
      name.style.opacity = String(Math.abs(2 * s - 1));
      const wide = name.getComputedTextLength() / 2, end = INTERCHANGES[portIndex].end ? -1 : 1;
      name.setAttribute('font-size', String(mix(14 * cam.k, 20 * portFit.k)));
      name.setAttribute('x', String(mix(cam.x + (hub[0] + label[0]) * cam.k + end * wide, inPort[0] + inPort[2] / 2)));
      name.setAttribute('y', String(mix(cam.y + (hub[1] + label[1]) * cam.k, inPort[1] - 18 * portFit.k)));
    }
    layers.port.current?.style.setProperty('--grow', String(smooth(open, 0.72, 1)));
    place(option.current, optionFit);
    place(live.current, fit(LIVE_BOX, region));
    fade(layers.hub.current, small ? 0 : [smooth(e, 0.01, 0.1), 1 - smooth(e, 0.7, 0.95), 0, 0, 0, 0][i]);
    fade(layers.map.current, [1 - smooth(e, 0.12, 0.55), smooth(e, 0.5, 0.88), 1, 1 - smooth(e, 0.55, 1), 0, 0][i]);
    fade(layers.port.current, open > 0.72 ? 1 : 0);
    fade(layers.option.current, [0, 0, 0, smooth(e, 0.5, 0.95), 1 - smooth(e, 0, 0.5), 0][i]);
    fade(layers.live.current, [0, 0, 0, 0, smooth(e, 0.4, 0.9), 1][i]);
  }, portIndex);
  return { map, port, option, live, layers, hubBox, hubName };
}

/** A stop on the map. When a change reaches it, it opens into a glass tile. */
function Stop({ block, view, onPick }: { block: Block; view: View; onPick: (id: string) => void }) {
  const [x, y] = at(block.at), { color } = PROVIDERS[block.provider];
  const lit = view.lit?.has(block.id) ?? false, dim = view.lit !== null && !lit, picks = view.chapter === 2;
  const size = lit ? 46 : dim ? 20 : 25;
  return (
    <g className={`stop${picks ? ' picks' : ''}`} {...(picks && { role: 'button', tabIndex: 0, 'aria-label': `Change ${block.label}`, 'aria-pressed': view.source === block.id,
      onClick: () => onPick(block.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(block.id); } } })}>
      <rect className="hit" x={x - 60} y={y - 33} width="120" height="66" fill="transparent" />
      {view.source === block.id && <circle key={view.source} className="ring" cx={x} cy={y} r="42" fill="none" stroke={MINT} strokeWidth="2" />}
      <rect className="tile" x={x - size / 2} y={y - size / 2} width={size} height={size} rx={lit ? 11 : size / 2} fill={lit ? '#172322' : '#0a0d0d'} stroke={lit ? MINT : dim ? '#4f5a56' : '#fff'} strokeWidth={lit ? 2 : 4} />
      <g className="glyph" opacity={lit ? 1 : 0}><Glyph icon={block.icon} x={x} y={y} color={color} /></g>
      <text className="name" x={x} y={block.below ? y + (lit ? 40 : 34) : y - (lit ? 31 : 22)} textAnchor="middle" fill={dim ? '#75817d' : '#f4f8f6'}>{block.label}</text>
    </g>
  );
}

/** The team that runs the pipeline, glad that nobody goes around it. Only on the first screen. */
function PlatformTeam({ shown }: { shown: boolean }) {
  return (
    <g className="fade" opacity={shown ? 1 : 0}>
      <rect x={GX - GW / 2 - 18} y="28" width={GW + 36} height="582" rx="20" fill={MINT} fillOpacity=".05" stroke={MINT} strokeOpacity=".22" />
      {/* Lucide's hard hat, with a smile under it. */}
      <g transform={`translate(${GX - GW / 2 + 2} 34) scale(1.3)`} fill="none" stroke={MINT} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5M14 6a6 6 0 0 1 6 6v3M4 15v-3a6 6 0 0 1 6-6" /><rect x="2" y="15" width="20" height="4" rx="1" />
        <path d="M5 19a7 7.500 0 0 0 14 0M9.300 21.600h.01M14.700 21.600h.01M9.800 23.600q2.200 1.500 4.400 0" />
      </g>
      <text x={GX - GW / 2 + 42} y="62" className="team">Platform team</text>
    </g>
  );
}

/** A few hearts leave the last gate each time a line's white stripe gets there, but only on every fourth one. */
function Hearts({ shown }: { shown: boolean }) {
  const [due, setDue] = useState<number[]>([]);
  /* .flow runs 666 units in 6 seconds: when does the stripe of line i reach the end of its path? */
  useEffect(() => setDue(LINES.map((l, i) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', linePath(l, i));
    return ((path.getTotalLength() % 666) / 111 - i * 1.7 + 12) % 6 + ((i * 2) % 4) * 6;
  })), []);
  if (reduced) return null;
  return (
    <g className="fade" opacity={shown ? 1 : 0} aria-hidden pointerEvents="none">
      {due.flatMap((delay, i) => [0, 1, 2].map((n) => (
        <g key={`${i}${n}`} className="heart" style={{ animationDelay: `${delay + n * 0.28}s`, '--drift': `${[-16, 6, 20][n]}px` } as React.CSSProperties}>
          <Glyph icon="heart" x={GX + 106 - i * 13} y={GATE_Y(5) - 4} color="#ff7f9f" size={[20, 15, 17][n]} fill="#ff7f9f" />
        </g>
      )))}
    </g>
  );
}

/** What shows of the lines: everything, or only what the state panel holds. */
const Clip = () => <clipPath id="inside"><rect x={-13} y={-40} width={ZW + 25} height={ZH + 50} rx="18" /></clipPath>;

function Estate({ view, onPick, onPort }: { view: View; onPick: (id: string) => void; onPort: (i: number) => void }) {
  const lit = view.lit, state = view.chapter === 3;
  const edges = lit ? EDGES.filter((e) => lit.has(e.from) && lit.has(e.to)) : [];
  const key = `${view.chapter}-${view.source}-${lit?.size}`;
  return (
    <>
      <g className="fade" opacity={state ? 0 : 1}>
        {LANES.map((l, i) => <g key={l}><rect x={i * 2 * CW} width={2 * CW} height={ZH} fill="#fff" opacity={[0.014, 0.034, 0.06][i]} /><text x={i * 2 * CW + 14} y="22" className="small">{l}</text></g>)}
      </g>
      <g className="fade" opacity={state ? 1 : 0}>
        <g className="fade" opacity={view.split ? 0 : 1}><Glass x={-13} y={-40} w={ZW + 26} h={ZH + 50} r={18} on faint /><text x="8" y="-14" className="mono" fill={MINT}>one state</text></g>
        <g className="fade" opacity={view.split ? 1 : 0}>{TEAM_ROWS.map(([r, n], i) => <Glass key={r} x={-13} y={HEAD + r * RH + 4 - (i ? 0 : 40)} w={ZW + 26} h={n * RH - 8 + (i ? 0 : 40) + (i === 2 ? 14 : 0)} r={14} on faint />)}</g>
      </g>
      {TEAMS.map((t, i) => { const y = HEAD + TEAM_ROWS[i][0] * RH; return <g key={t}>{i > 0 && <path className="fade" d={`M0 ${y}H${ZW}`} stroke="#fff" opacity={view.split ? 0 : 0.14} />}<text x="14" y={y + 21} className="team">{t}</text></g>; })}
      <Clip />
      <g className="fade" opacity={lit ? 0.14 : 1} clipPath={state ? 'url(#inside)' : undefined}>
        {LINES.map((l, i) => <path key={l[0]} d={linePath(l, i)} fill="none" stroke={PROVIDERS[l[0]].color} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />)}
        {LINES.map((l, i) => <path key={l[0]} className="flow" style={{ animationDelay: `${i * -1.700}s` }} d={linePath(l, i)} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />)}
      </g>
      <PlatformTeam shown={view.chapter === 0} />
      <g className="fade" opacity={state ? 0 : lit ? 0.45 : 1}>
        {GATES.map((g, i) => <g key={g}><Glass x={GX - GW / 2} y={GATE_Y(i)} w={GW} h={GATE_H} /><Check x={GX - GW / 2 + 28} y={GATE_Y(i) + 27} /><text x={GX - GW / 2 + 52} y={GATE_Y(i) + 33} className="gate">{g}</text></g>)}
      </g>
      <Hearts shown={view.chapter === 0} />
      <g className="fade" opacity={view.chapter > 1 ? 0 : 1} pointerEvents={view.chapter ? 'none' : undefined}>
        {INTERCHANGES.map(({ at: hub, rows, label, end }, i) => {
          const [x] = at(hub), top = at([0, rows[0]])[1] - 20, bottom = at([0, rows[1]])[1] + 20, y = at(hub)[1];
          return (
            <g key={i} className="hub" role="button" tabIndex={view.chapter ? -1 : 0} aria-label={`Open ${PORTS[i].iface}`} onClick={() => onPort(i)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPort(i); } }}>
              <rect x={x - 18} y={top} width="36" height={bottom - top} rx="18" fill="#0a0d0d" stroke={MINT} strokeWidth="3" />
              {i === 0 && <circle cx={x} cy={at([0, 3])[1]} r="12.5" fill="#0a0d0d" stroke="#fff" strokeWidth="4" />}
              <text x={x + label[0]} y={y + label[1]} textAnchor={end ? 'end' : 'start'} className="mono" fill={MINT}>{PORTS[i].iface}</text>
            </g>
          );
        })}
      </g>
      <g key={key}>{edges.map((e) => <path key={e.from + e.to} className="draw" pathLength="1" d={edgePath(e)} fill="none" stroke={MINT} strokeWidth="7" strokeLinecap="round" />)}</g>
      {BLOCKS.map((b) => <Stop key={b.id} block={b} view={view} onPick={onPick} />)}
      {edges.map((e) => { const [x, y] = at(e.tag); return <text key={e.from + e.to} className="mono tag-in" x={x + (e.side ? 12 : 0)} y={y + (e.side ? 4 : 20)} textAnchor={e.side ? 'start' : 'middle'} fill={MINT}>{e.contract}</text>; })}
    </>
  );
}

/** A station with its icon, as the map shows one that a change reaches. */
const Station = ({ x, y, icon, color, name, on }: { x: number; y: number; icon: Icon; color: string; name: string; on: boolean }) => (
  <>
    <rect className="tile" x={x - 23} y={y - 23} width="46" height="46" rx="11" fill={on ? '#172322' : '#0d1312'} stroke={on ? MINT : '#5a6662'} strokeWidth={on ? 2.5 : 2} />
    <Glyph icon={icon} x={x} y={y} color={color} />
    <text x={x} y={y - 33} textAnchor="middle" className="name" fill={on ? '#fff' : '#a9b5b0'}>{name}</text>
  </>
);

/** One contract up close: every provider's line that can meet an AWS construct at this interchange. The camera draws the interchange itself. */
function PortView({ view, onTarget }: { view: View; onTarget: (i: number) => void }) {
  const p = PORTS[view.port], t = p.targets[view.target], n = p.targets.length;
  const pitch = Math.min(122, 540 / n), y = (i: number) => 290 + (i - (n - 1) / 2) * pitch;
  const color = PROVIDERS[t.provider].color, lane = (i: number) => 280 + (i - (n - 1) / 2) * 24;
  const line = (i: number) => route([[90, y(i)], [236, y(i)], [310, lane(i)], [392, lane(i)]], 34);
  const plan = [...(t.brings ?? []).map((x) => [x, false] as const), ...t.adds.map((x) => [x, true] as const)];
  return (
    <>
      {p.targets.map((x, i) => i !== view.target && <path key={x.name} className="grow in" pathLength="1" d={line(i)} fill="none" stroke={PROVIDERS[x.provider].color} strokeWidth="9" opacity=".25" />)}
      <path className="grow in" pathLength="1" d={line(view.target)} fill="none" stroke={color} strokeWidth="10" />
      <path className="grow out" pathLength="1" d="M392 280H633" stroke={MINT} strokeWidth="10" />
      <g className="arrive"><path key={`${p.iface}${t.name}`} className="flow" d={`${line(view.target)} L392 280 L633 280`} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></g>
      <g className="arrive">
        {p.targets.map((x, i) => (
          <g key={x.name} className="stop picks" role="button" tabIndex={view.chapter === 1 ? 0 : -1} aria-pressed={i === view.target} aria-label={`${x.name}: ${x.what}`} onClick={() => onTarget(i)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTarget(i); } }}>
            <rect className="hit" x="4" y={y(i) - 52} width="172" height="80" rx="10" fill="transparent" />
            <Station x={90} y={y(i)} icon={x.icon} color={PROVIDERS[x.provider].color} name={x.name} on={i === view.target} />
          </g>
        ))}
        <Station x={633} y={280} icon={p.icon} color={PROVIDERS.aws.color} name={p.receiver} on />
        <g key={`${p.iface}-${t.name}`} className="tag-in">
          <path d="M633 304V346" stroke={MINT} strokeWidth="2.500" />
          <Glass x={476} y={346} w={314} h={44 + plan.length * 28} r={12} />
          <text x="494" y="372" className="small">In the plan</text>
          {plan.map(([name, adds], i) => <text key={name} x="494" y={399 + i * 28} className="mono plain" fill={adds ? MINT : '#c8d2ce'}>{adds ? '+ ' : '  '}{name}</text>)}
        </g>
      </g>
    </>
  );
}

/** The same app, and one more contract: whoever implements it decides where the app goes. */
function OptionView({ view }: { view: View }) {
  const up = route([[330, 186], [372, 186], [430, 100], [500, 100]], 28), down = route([[330, 234], [372, 234], [430, 320], [500, 320]], 28);
  const track = (d: string, on: boolean, color: string) => <><path className="fade" d={d} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" opacity={on ? 1 : 0.15} />{on && <path className="flow" d={d} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />}</>;
  const card = (x: number, y: number, title: string, sub: string, on: boolean) => <g className="fade" opacity={on ? 1 : 0.42}><Glass x={x} y={y - 42} w={x ? 260 : 238} h={84} r={14} on={on && x > 0} /><text x={x + 24} y={y - 4} className="gate">{title}</text><text x={x + 24} y={y + 20} className="small">{sub}</text></g>;
  return (
    <>
      {view.option ? <>{track(up, false, PROVIDERS.aws.color)}{track(down, true, MINT)}</> : <>{track(down, false, MINT)}{track(up, true, PROVIDERS.aws.color)}</>}
      <path d="M238 210H330" stroke={view.option ? MINT : PROVIDERS.aws.color} strokeWidth="9" />
      <rect x="311" y="152" width="38" height="116" rx="19" fill="#0a0d0d" stroke={MINT} strokeWidth="4" />
      <text x="349" y="134" textAnchor="end" className="mono port-name" fill={MINT}>ISynthesisBackendBeta1</text>
      {card(0, 210, 'Your AWS CDK app', 'cdk deploy', true)}
      {card(500, 100, 'CloudFormation', 'as it works today', !view.option)}
      {card(500, 320, 'Terraform or OpenTofu', 'in the pipeline you run', view.option)}
    </>
  );
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** How long a train takes to reach the end of its line: the same as .train in estate.css. */
const CROSSING = reduced ? 600 : 2000;

/** A remark, newest first in the stack. No text yet: the conductor is still thinking about this choice. */
interface Remark { id: number; about?: Choice; text?: string }
/** How strongly each place in the stack shows. The fourth has left: it fades while it moves on. */
const STACK = [1, 0.8, 0.6, 0], STACK_Y = 528, STACK_PITCH = 62;

/**
 * Thinks while a train crosses, then types its remark as the train arrives. The crossing covers the wait
 * for an answer; a slower one keeps the dots going. One remark at a time for the whole room: see lib/room.
 * Each new remark pushes the ones before it down.
 */
function Conductor() {
  const [remarks, setRemarks] = useState<Remark[]>([{ id: 0, text: 'Send something. I will keep the trains running.' }]);
  const [typed, setTyped] = useState(Infinity);
  useEffect(() => {
    let gone = false, last = '';
    /* The room sends "thinking" and then the remark, the same to every screen. This one waits for its train, then types. */
    const started = new globalThis.Map<number, number>();
    const say = async (id: number, line: string) => {
      const since = started.get(id);
      started.delete(id);
      if (since === undefined) setRemarks((all) => [{ id }, ...all].slice(0, STACK.length)); // this screen joined in between
      else await wait(Math.max(0, since + CROSSING - performance.now()));
      if (gone) return;
      last = line;
      setTyped(reduced ? Infinity : 0);
      setRemarks((all) => all.map((r) => (r.id === id ? { id, text: line } : r)));
      for (let n = 1; !reduced && n <= line.length; n++) { await wait(32); if (gone) return; setTyped(n); }
    };
    const stop = onConductor((said) => {
      if ('text' in said) { void say(said.id, said.text); return; }
      started.set(said.id, performance.now());
      setTyped(Infinity);
      setRemarks((all) => [{ id: said.id, about: said.choice }, ...all].slice(0, STACK.length));
      /* Lost the connection halfway: no dots for ever. */
      setTimeout(() => { if (!gone && started.has(said.id)) void say(said.id, written(said.choice, last)); }, 12_000);
    });
    return () => { gone = true; stop(); };
  }, []);
  const { about } = remarks[0], middle = STACK_Y + 27;
  return (
    <g>
      {remarks.map(({ id, about, text = '' }, i) => (
        <g key={id} className="remark" style={{ transform: `translateY(${i * STACK_PITCH}px)`, opacity: STACK[i] }} aria-hidden>
          <g className={id ? 'remark-in' : undefined}>
            <Glass x={104} y={STACK_Y} w={776} h={54} r={14} />
            {about
              ? <g data-thinking>{[0, 1, 2].map((n) => <circle key={n} className="thinking-dot" style={{ animationDelay: `${n * 0.16}s` }} cx={138 + n * 20} cy={middle} r="5.500" fill={LINE_COLOR[about]} />)}</g>
              : <text x="130" y={middle + 7} className="quip">{i ? text : text.slice(0, typed)}{!i && typed < text.length && <tspan fill={MINT} dx="3">▍</tspan>}</text>}
          </g>
        </g>
      ))}
      <circle cx="52" cy={middle} r="30" fill="#172322" stroke={MINT} strokeWidth="2.5" strokeOpacity={about ? 0.25 : 1} />
      {about && <circle className="thinking-ring" cx="52" cy={middle} r="30" fill="none" stroke={LINE_COLOR[about]} strokeWidth="2.5" strokeLinecap="round" pathLength="100" strokeDasharray="28 72" />}
      <Glyph icon="conductor" x={52} y={middle - 1} color={MINT} size={34} />
      {/* Read out once, whole, instead of letter by letter. */}
      <text x="130" y={middle} opacity="0" aria-live="polite">{remarks.find((r) => r.text)?.text}</text>
    </g>
  );
}

/** Every phone sends a train down its provider's line, through the gates, and the room's tracker grows. */
function LiveView() {
  const [trains, setTrains] = useState<{ id: number; choice: Choice }[]>([]);
  const [arrived, setArrived] = useState<Partial<Record<Choice, number>>>({});
    const y = (c: Choice) => 92 + CHOICES.indexOf(c) * 54, gx = (i: number) => 164 + i * 66;
  const done = (id: number, choice: Choice) => { setTrains((all) => all.filter((x) => x.id !== id)); setArrived((a) => ({ ...a, [choice]: (a[choice] ?? 0) + 1 })); };
  /* At most 60 trains on screen at once. In a bigger burst the rest are counted right away, without a train. */
  const moving = useRef(0);
  moving.current = trains.length;
  useEffect(() => { let id = 0; return onCrossing((choice) => {
    if (moving.current >= 60) { setArrived((a) => ({ ...a, [choice]: (a[choice] ?? 0) + 1 })); return; }
    moving.current++;
    setTrains((all) => [...all, { id: ++id, choice }]);
  }); }, []);
  const best = Math.max(0, ...Object.values(arrived)), scale = 206 / Math.max(6, best);
  return (
    <>
      <text x="596" y="34" className="team">This room</text>
      {CHOICES.map((c) => {
        const n = arrived[c] ?? 0, leads = n > 0 && n === best;
        return (
          <g key={c}>
            <path d={`M146 ${y(c)}H590`} stroke={LINE_COLOR[c]} strokeWidth="8" strokeLinecap="round" opacity={n ? 1 : 0.28} className="fade" />
            <text x="128" y={y(c) + 6} textAnchor="end" className="name" fill={n ? '#fff' : '#b9c4c0'}>{c}</text>
            <rect x="596" y={y(c) - 18} width="206" height="36" rx="8" fill="#fff" opacity=".05" />
            <rect className="pip" x="596" y={y(c) - 18} width={n * scale} height="36" rx="8" fill={LINE_COLOR[c]} />
            <text x="818" y={y(c) + 8} className={leads ? 'count leads' : 'count'} fill={n ? '#fff' : '#66726e'}>{n}</text>
          </g>
        );
      })}
      {trains.map(({ id, choice }) => <g key={id} className="train" onAnimationEnd={() => done(id, choice)}>
        <rect x="146" y={y(choice) - 13} width="58" height="26" rx="13" fill={LINE_COLOR[choice]} stroke="#fff" strokeWidth="2.500" />
        {[163, 175, 187].map((x) => <circle key={x} cx={x} cy={y(choice)} r="3.500" fill="#0a0d0d" />)}
      </g>)}
      {GATES.map((g, i) => { const words = g.split(' '); return <g key={g}>
        <rect x={gx(i)} y="4" width="60" height="504" rx="11" fill="url(#pane)" stroke="#fff" strokeOpacity=".26" />
        {words.map((word, n) => <text key={word} x={gx(i) + 30} y={33 + (n - (words.length - 1) / 2) * 17} textAnchor="middle" className="small bright">{word}</text>)}
      </g>; })}
      <Conductor />
    </>
  );
}

export function Map({ view, onPick, onTarget, onPort }: { view: View; onPick: (id: string) => void; onTarget: (i: number) => void; onPort: (i: number) => void }) {
  const { map, port, option, live, layers, hubBox, hubName } = useCamera(view.port);
  /* Past the state chapter the map keeps the look it had there while it shrinks into the switch. */
  const estate = view.chapter > 3 ? { ...view, chapter: 3 } : view;
  return (
    <svg className="map" role="group" aria-label="Map of a cloud estate: each provider is a line, each resource a stop">
      <Fills />
      <g ref={layers.map}><g ref={map}><Estate view={estate} onPick={onPick} onPort={onPort} /></g></g>
      <g ref={layers.port} data-port><g ref={port}><PortView view={view} onTarget={onTarget} /></g></g>
      <g ref={layers.hub} data-port pointerEvents="none">
        <rect ref={hubBox} fill="#0a0d0d" stroke={MINT} /><text ref={hubName} textAnchor="middle" className="hub-name" fill={MINT}>{PORTS[view.port].iface}</text>
      </g>
      <g ref={layers.option}><g ref={option}><OptionView view={view} /></g></g>
      <g ref={layers.live}><g ref={live}><LiveView /></g></g>
    </svg>
  );
}
