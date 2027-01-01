import json from '../../data/gather.json';
import { Rng } from '../core/rng';
import type { Point } from '../core/settings';
import { deepAt, roadEdge } from './grow';
import { GameMap, type MapData, type MapObject } from './map';
import { OPEN } from './open';
import { VILLAGES } from './village';

/** One kind of thing that can be gathered. */
export interface NodeKind {
  gives: Record<string, [number, number]>;
  tool?: string;
  strokes: number;
  seconds: number;
  clip: string;
  sound: string;
  days: number;
  home: 'wood' | 'rock' | 'meadow' | 'wet' | 'shade' | 'bank';
}
export const gatherRules = json;
export const NODE_KINDS = json.kinds as unknown as Record<string, NodeKind>;
/** One place where something grows. `x`, `y` is the thing itself, `at` is where somebody can stand. */
export interface GatherNode extends Point {
  id: number;
  kind: string;
  at: Point;
}
type Wish = [kind: string, n: number, at?: [number, number, number]];
const AREAS = json.areas as unknown as Record<string, Wish[]>;

const WET = new Set(['water', 'shallow', 'sea']);
const sown = new Map<string, GatherNode[]>();
/** Everything that can be gathered in an area. It is always in the same places: whoever has found silver once finds it again. */
export function nodesOf(map: MapData): readonly GatherNode[] {
  if (map.nodes) return map.nodes;
  const wishes = AREAS[map.id];
  if (!wishes || !map.open) return [];
  const known = sown.get(map.id);
  if (known) return known;
  const m = new GameMap(map);
  const rng = new Rng([...map.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0);
  // Only where one can walk to
  const reach = new Uint8Array(m.w * m.h);
  const list: number[] = [];
  for (const [x, y] of [[map.start.x, map.start.y], ...(OPEN[map.id]?.exits ?? []).map((e) => e.in)] as [number, number][]) {
    const k = Math.floor(y) * m.w + Math.floor(x);
    if (m.blocks(x, y) || reach[k]) continue;
    reach[k] = 1;
    list.push(k);
  }
  for (let i = 0; i < list.length; i++) {
    const [x, y] = [list[i]! % m.w, Math.floor(list[i]! / m.w)];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [a, b] = [x + dx, y + dy];
      const k = b * m.w + a;
      if (a < 0 || b < 0 || a >= m.w || b >= m.h || reach[k] || m.blocks(a + 0.5, b + 0.5)) continue;
      reach[k] = 1;
      list.push(k);
    }
  }
  const towns = (map.villages ?? []).map((v) => VILLAGES[v]!);
  const near = (x: number, y: number, r: number, what: (c: string) => boolean): boolean => {
    for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) if (Math.hypot(a + 0.5 - x, b + 0.5 - y) <= r + 0.5 && what(m.cell(a + 0.5, b + 0.5))) return true;
    return false;
  };
  const rocks = map.objects.filter((o) => /^(rock|moss_rock|cairn|menhir|mine_mouth|ore_cart)/.test(o.type));
  const houses = map.objects.filter((o) => o.type === 'building');
  const wet = m.w * m.h > 0 && map.rows.some((r) => /[wvS]/.test(r));
  const clear = (x: number, y: number, r: number): boolean => {
    const q = { x, y };
    return !m.collide(q, r) || Math.hypot(q.x - x, q.y - y) < 0.05;
  };
  const out: GatherNode[] = [];
  const fits = (home: NodeKind['home'], x: number, y: number, set: boolean): Point | null => {
    const c = m.cell(x, y);
    if (!reach[Math.floor(y) * m.w + Math.floor(x)] || !clear(x, y, 0.55)) return null;
    if (home === 'bank') {
      if (WET.has(c) && c !== 'shallow') return null;
      // The water has to be deep enough for a fish, and close enough for a line
      for (let k = 0; k < 8; k++) {
        const q = { x: x + Math.cos(k * 0.785) * 1.7, y: y + Math.sin(k * 0.785) * 1.7 };
        const d = m.cell(q.x, q.y);
        if (d === 'water' || d === 'sea') return q;
      }
      return null;
    }
    if (c !== 'grass' && c !== 'snow' && !(c === 'sand' && home !== 'meadow') && !(c === 'rock' && home === 'rock')) return null;
    const thick = (d: string): boolean => d === 'thicket';
    const deep = map.grow ? deepAt(map.grow, x, y) : 0;
    const ok = set || { wood: near(x, y, 3, thick) || deep > 0.05 || c === 'sand' || !map.grow, rock: near(x, y, 2.5, (d) => d === 'wall' || d === 'rock') || rocks.some((o) => Math.hypot(o.x - x, o.y - y) < 5), meadow: !near(x, y, 1.6, thick) && deep < 0.02, wet: !wet || near(x, y, 2.6, (d) => WET.has(d)), shade: near(x, y, 2, thick) || deep > 0.08 || !map.grow }[home];
    return ok ? { x, y } : null;
  };
  for (const [kind, n, at] of wishes) {
    const K = NODE_KINDS[kind]!;
    let left = n;
    for (const k of rng.shuffle([...list])) {
      if (!left) break;
      const [x, y] = [(k % m.w) + rng.range(0.15, 0.85), Math.floor(k / m.w) + rng.range(0.15, 0.85)];
      if (x < 2 || y < 2 || x > m.w - 2 || y > m.h - 2 || (at && Math.hypot(x - at[0], y - at[1]) > at[2])) continue;
      if (towns.some((v) => Math.hypot(v.x - x, v.y - y) < v.r * (at && K.home === 'rock' ? 0.35 : 0.95)) || out.some((o) => Math.hypot(o.x - x, o.y - y) < (at ? 2.6 : 5))) continue;
      // Not in front of a door, and not in the middle of a lane
      if (houses.some((o) => x > o.x - 1 && x < o.x + Number(o.w) + 1 && y > o.y - 1 && y < o.y + 2.6) || (map.grow && roadEdge(map.grow, x, y) < 0.9)) continue;
      // Whatever one cannot walk through needs room around it
      if ((K.home === 'rock' || K.home === 'wood') && !clear(x, y, 1.25)) continue;
      const spot = fits(K.home, x, y, !!at && K.home === 'rock');
      if (!spot) continue;
      out.push({ id: out.length, kind, x: spot.x, y: spot.y, at: { x, y } });
      left--;
    }
  }
  sown.set(map.id, out);
  return out;
}
/** Puts all of it on the map. */
export function sow(map: MapData): MapData {
  const nodes = nodesOf(map);
  if (!nodes.length) return map;
  return { ...map, nodes, objects: [...map.objects, ...nodes.filter((n) => n.kind !== 'fish').map((n): MapObject => ({ type: `gn_${n.kind}`, x: n.x, y: n.y, node: n.id }))] };
}
