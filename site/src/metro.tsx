/** What the metro drawings share: rounded routes, glass panels, and fitting a drawing into the window. */
import { useEffect, useRef } from 'react';
import { scroll } from './scroll';

export type Point = [number, number];
export type Box = [number, number, number, number];
export const MINT = '#1fe39b';
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A path through these points, with every corner rounded. */
export function route(points: Point[], radius = 22): string {
  let d = `M${points[0]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const q = points[i];
    const cut = (a: Point): Point => {
      const l = Math.hypot(a[0] - q[0], a[1] - q[1]) || 1, k = Math.min(radius, l / 2) / l;
      return [q[0] + (a[0] - q[0]) * k, q[1] + (a[1] - q[1]) * k];
    };
    d += ` L${cut(points[i - 1])} Q${q} ${cut(points[i + 1])}`;
  }
  return `${d} L${points.at(-1)}`;
}

/** Scale, and the offset that puts `box` in the middle (or at the left) of a part of the window. */
export function fit(box: Box, [x, y, w, h]: Box, max = 1.35, left = false) {
  const k = Math.min(w / box[2], h / box[3], max);
  return { k, x: left ? x - box[0] * k : x + w / 2 - (box[0] + box[2] / 2) * k, y: y + h / 2 - (box[1] + box[3] / 2) * k };
}
export type Fit = ReturnType<typeof fit>;

/** Moves between two fits while keeping one point of the drawing on a straight course, so a zoom never swings. */
export function between(a: Fit, b: Fit, e: number, focus: Point): Fit {
  const k = a.k * (b.k / a.k) ** e;
  const on = (axis: 0 | 1, p: number, q: number) => { const s = p + focus[axis] * a.k; return s + (q + focus[axis] * b.k - s) * e - focus[axis] * k; };
  return { k, x: on(0, a.x, b.x), y: on(1, a.y, b.y) };
}
export const smooth = (v: number, from = 0, to = 1) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
export const place = (el: SVGGElement | null, { x, y, k }: Fit) => el?.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
export const fade = (el: SVGGElement | null, opacity: number) => { if (el) { el.style.opacity = String(opacity); el.style.visibility = opacity < 0.01 ? 'hidden' : 'visible'; } };

/** Calls `draw` when the eased scroll position or the window changes. `watch` forces a redraw. */
export function useScrollFrames(draw: (chapter: number, w: number, h: number) => void, watch: unknown = 0) {
  const latest = useRef(draw), seen = useRef(watch);
  latest.current = draw; seen.current = watch;
  useEffect(() => {
    let frame = 0, last = performance.now(), now = scroll.chapter, drawn = '';
    const tick = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      now = reduced ? Math.round(scroll.chapter) : now + (scroll.chapter - now) * (1 - Math.exp(-8 * dt));
      if (Math.abs(now - scroll.chapter) < 0.0005) now = reduced ? now : scroll.chapter;
      const w = document.documentElement.clientWidth, h = innerHeight, key = `${now.toFixed(4)} ${w} ${h} ${seen.current}`;
      if (key !== drawn) { drawn = key; latest.current(now, w, h); }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
}

export const Glass = ({ x, y, w, h, r = 10, on = false, faint = false }: { x: number; y: number; w: number; h: number; r?: number; on?: boolean; faint?: boolean }) => (
  <>
    <rect x={x} y={y} width={w} height={h} rx={r} fill="#10181a" fillOpacity=".8" />
    <rect x={x + 0.5} y={y + 0.5} width={w - 1} height={h - 1} rx={r} fill={faint ? 'url(#faint)' : 'url(#glass)'} stroke={on ? MINT : '#fff'} strokeOpacity={on ? 0.95 : 0.28} />
  </>
);
export const Check = ({ x, y }: { x: number; y: number }) => (
  <><circle cx={x} cy={y} r="10" fill={MINT} /><path d={`M${x - 4.5} ${y}l3.2 3.4 5.8-6.6`} fill="none" stroke="#07100c" strokeWidth="2.3" /></>
);
export const Fills = () => (
  <defs>
    <linearGradient id="glass" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".17" /><stop offset="1" stopColor="#fff" stopOpacity=".045" /></linearGradient>
    <linearGradient id="faint" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".07" /><stop offset="1" stopColor="#fff" stopOpacity=".015" /></linearGradient>
    <linearGradient id="pane" x2="0" y2="1"><stop stopColor="#dff" stopOpacity=".16" /><stop offset="1" stopColor="#dff" stopOpacity=".05" /></linearGradient>
  </defs>
);
