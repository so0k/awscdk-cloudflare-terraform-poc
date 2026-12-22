import {
  Activity, Bell, Bot, BotMessageSquare, Box, Boxes, Cable, Database, GitBranch, Globe, Heart, KeyRound, Layers, Link, List,
  Network, Cylinder, ShieldCheck, Lambda, Target, Users, Workflow, Zap, type LucideIcon,
} from 'lucide-react';

export const ICONS = {
  net: Network, globe: Globe, shield: ShieldCheck, key: KeyRound, bus: Cable, repo: GitBranch, layers: Layers, link: Link,
  table: Database, fn: Lambda, bolt: Zap, bell: Bell, target: Target, bot: Bot, conductor: BotMessageSquare, box: Box,
  person: Users, queue: Boxes, steps: Workflow, lines: List, bucket: Cylinder, pulse: Activity, heart: Heart,
} satisfies Record<string, LucideIcon>;
export type Icon = keyof typeof ICONS;

/** Placed by its centre, so callers put it where a stop is. */
export function Glyph({ icon, x, y, color, size = 22, fill = 'none' }: { icon: Icon; x: number; y: number; color: string; size?: number; fill?: string }) {
  const Drawn = ICONS[icon];
  return <Drawn x={x - size / 2} y={y - size / 2} size={size} color={color} fill={fill} aria-hidden />;
}
