import type { Point } from '../core/settings';
import { hash2, Rng } from '../core/rng';
import { toSegment } from '../core/space';
import { clouds } from '../art/noise';
import type { MapData, MapObject } from './map';

/** A plan for a piece of countryside. The game grows the woods and meadows around it. */
export interface GrowPlan {
  w: number;
  h: number;
  seed: number;
  roads: { width: number; points: [number, number][] }[];
  ponds: { x: number; y: number; rx: number; ry: number }[];
  /** Places kept open, such as a camp or a fighting ground. */
  clearings: { x: number; y: number; r: number }[];
}

/** Distance in metres to the edge of the nearest road. Below zero is on the road. */
export function roadEdge(plan: GrowPlan, x: number, y: number): number {
  let best = 99;
  for (const r of plan.roads) {
    for (let i = 1; i < r.points.length; i++) {
      const [ax, ay] = r.points[i - 1]!;
      const [bx, by] = r.points[i]!;
      best = Math.min(best, toSegment(x, y, ax, ay, bx, by) - r.width / 2);
    }
  }
  return best;
}
/** Below 1 is water. */
export const pondEdge = (plan: GrowPlan, x: number, y: number): number => plan.ponds.reduce((n, p) => Math.min(n, Math.hypot((x - p.x) / p.rx, (y - p.y) / p.ry)), 9);
const openness = (plan: GrowPlan, p: Point): number => plan.clearings.reduce((n, c) => Math.min(n, Math.hypot(p.x - c.x, p.y - c.y) - c.r), 99);

/** Which kind of wood grows here: 0 is green and gold, 1 is deep rose. */
export const mood = (x: number, y: number, seed: number): number => Math.max(0, Math.min(1, (clouds(x * 0.045 + 7, y * 0.05, seed + 40, 2) - 0.4) * 4));

export function grow(data: MapData): MapData {
  const plan = data.grow;
  if (!plan) return data;
  const rng = new Rng(plan.seed);
  const rows: string[] = [];
  const open: boolean[] = [];
  for (let y = 0; y < plan.h; y++) {
    let row = '';
    for (let x = 0; x < plan.w; x++) {
      const p = { x: x + 0.5, y: y + 0.5 };
      const rim = Math.min(p.x, p.y, plan.w - p.x, plan.h - p.y);
      const wild = clouds(p.x * 0.16, p.y * 0.16, plan.seed, 3);
      const road = roadEdge(plan, p.x, p.y);
      const clear = openness(plan, p);
      const thick = road > 0.8 && clear > 0.5 && pondEdge(plan, p.x, p.y) > 1.3 && (rim < 2.2 + wild * 4 || wild > 0.68);
      open.push(!thick);
      row += thick ? 'T' : pondEdge(plan, p.x, p.y) < 0.94 ? 'w' : road < 0 ? 'r' : 'g';
    }
    rows.push(row);
  }
  const objects: MapObject[] = [...data.objects];
  const trees: Point[] = data.objects.filter((o) => o.type !== 'log').map((o) => ({ x: o.x, y: o.y }));
  const put = (type: string, x: number, y: number, gap: number, extra: Record<string, unknown> = {}): void => {
    if (trees.some((t) => Math.hypot(t.x - x, t.y - y) < gap)) return;
    trees.push({ x, y });
    objects.push({ type, x, y, ...extra });
  };
  const kind = (x: number, y: number): string => {
    // Whole stretches of wood share one colour. Now and then a stranger stands among them.
    const place = rng.chance(0.08) ? rng.next() : clouds(x * 0.075 + 20, y * 0.085, plan.seed + 70, 2);
    if (mood(x, y, plan.seed) > 0.5) return rng.chance(0.9) ? 'rose' : 'crimson';
    if (rng.chance(0.1)) return 'pine';
    return place < 0.46 ? 'green' : place < 0.56 ? 'amber' : 'crimson';
  };
  // Dense woods first, then single trees across the meadow
  for (let y = 0; y < plan.h; y += 1.35) {
    for (let x = 0; x < plan.w; x += 1.5) {
      const X = x + rng.range(0, 1.3);
      const Y = y + rng.range(0, 1.1);
      if (open[Math.min(plan.h - 1, Math.floor(Y)) * plan.w + Math.min(plan.w - 1, Math.floor(X))] === false) put('tree', X, Y, 1.7, { kind: kind(X, Y), look: rng.int(0, 2) });
    }
  }
  for (let i = 0; i < plan.w * plan.h * 0.05; i++) {
    const x = rng.range(3, plan.w - 3);
    const y = rng.range(3, plan.h - 3);
    if (roadEdge(plan, x, y) < 1.2 || openness(plan, { x, y }) < 1 || pondEdge(plan, x, y) < 1.35) continue;
    const roll = rng.next();
    if (roll < 0.3) put('tree', x, y, 3.4, { kind: kind(x, y), look: rng.int(0, 2) });
    else if (roll < 0.62) put('bush', x, y, 2, { kind: kind(x, y).replace('pine', 'green'), look: rng.int(0, 2) });
    else if (roll < 0.78) put('rock', x, y, 2, { look: rng.int(0, 2) });
    else put('mushroom', x, y, 1, { look: rng.int(0, 2) });
  }
  // Tall grass, thickest where the noise says so
  for (let i = 0; i < plan.w * plan.h * 0.62; i++) {
    const x = rng.range(1, plan.w - 1);
    const y = rng.range(1, plan.h - 1);
    if (roadEdge(plan, x, y) < 0.35 || pondEdge(plan, x, y) < 1.05 || openness(plan, { x, y }) < -2) continue;
    if (clouds(x * 0.3, y * 0.3, plan.seed + 5, 2) < 0.52) continue;
    const flowers = clouds(x * 0.22 + 9, y * 0.22, plan.seed + 90, 2) > 0.62 && rng.chance(0.5);
    objects.push({ type: 'tuft', x, y, kind: flowers ? 'lupin' : mood(x, y, plan.seed) > 0.5 ? 'rose' : hash2(Math.floor(x), Math.floor(y), 3) > 0.45 ? 'green' : 'gold', look: rng.int(0, 3) });
  }
  return { ...data, rows, objects };
}
