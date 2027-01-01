import type { Point } from '../core/settings';
import { hash2, Rng } from '../core/rng';
import { clouds } from '../art/noise';
import type { MapData, MapObject } from './map';

export interface Way {
  width: number;
  points: [number, number][];
  /** Laid with stones, as in a village street. */
  paved?: boolean;
  /** A brook: one can wade through it anywhere. */
  shoal?: boolean;
  /** The points are only corners: the way bends gently from one to the next. */
  bend?: boolean;
}
export interface Field {
  x: number;
  y: number;
  w: number;
  h: number;
  /** What grows there while there is peace. */
  crop?: 'wheat' | 'plough' | 'green' | 'stubble';
}
/** A plan for a piece of countryside. The game grows the woods and meadows around it. */
export interface GrowPlan {
  w: number;
  h: number;
  seed: number;
  roads: Way[];
  ponds: { x: number; y: number; rx: number; ry: number }[];
  /** Running water. Where a road meets it there is a bridge. */
  rivers?: Way[];
  /** Bridges of stone. Every other one is made of planks. */
  stone?: { x: number; y: number; r: number }[];
  /** Where the river is shallow from one side to the other. */
  fords?: { x: number; y: number; r: number }[];
  /** Ploughed land. */
  fields?: Field[];
  /** The war has been here: black trees, scorched grass. */
  burnt?: boolean;
  /** Whole woods of rose and crimson. 1 is the old forest, 0 has none. */
  rose?: number;
  /** Old forest: tall trees close together, with room to walk under them. */
  deep?: { x: number; y: number; rx: number; ry: number; dark: number }[];
  /** Places kept open, such as a camp or a fighting ground. */
  clearings: { x: number; y: number; r: number }[];
  /** Ground that many feet have walked bare: yards, market places. */
  worn?: { x: number; y: number; rx: number; ry: number; paved?: boolean }[];
  /** Rounded hills. They are only drawn: light on one side, shade on the other. */
  hills?: { x: number; y: number; rx: number; ry: number; h: number }[];
  /** How thick the woods are: 1 is a forest. */
  woods?: number;
  /** Which trees grow here most: "north" has more pines, "south" cypresses and olives. */
  land?: 'north' | 'south';
}

/** Goes gently through all corners. */
export function bend(points: readonly (readonly [number, number])[], step = 2.4): [number, number][] {
  const out: [number, number][] = [];
  const at = (i: number): readonly [number, number] => points[Math.max(0, Math.min(points.length - 1, i))]!;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const f = (a: number, b: number, c: number, d: number): number => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([Number(f(p0[0], p1[0], p2[0], p3[0]).toFixed(2)), Number(f(p0[1], p1[1], p2[1], p3[1]).toFixed(2))]);
    }
  }
  out.push([...at(points.length - 1)] as [number, number]);
  return out;
}

/** The pieces of all lines of a plan, each with the middle and the half size of its box, so that most are ruled out at once. */
interface Piece {
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  n: number;
  half: number;
  mx: number;
  my: number;
  hx: number;
  hy: number;
}
const cut = new WeakMap<readonly Way[], Piece[]>();
function piecesOf(list: readonly Way[]): Piece[] {
  let p = cut.get(list);
  if (!p) {
    p = list.flatMap((r) => r.points.slice(1).map(([bx, by], i): Piece => {
      const [ax, ay] = r.points[i]!;
      const [dx, dy] = [bx - ax, by - ay];
      return { ax, ay, dx, dy, n: dx * dx + dy * dy || 1, half: r.width / 2, mx: (ax + bx) / 2, my: (ay + by) / 2, hx: Math.abs(dx) / 2, hy: Math.abs(dy) / 2 };
    }));
    cut.set(list, p);
  }
  return p;
}
/** Distance in metres to the edge of the nearest road. Below zero is on the road. */
const lineEdge = (list: readonly Way[], x: number, y: number): number => {
  let best = 99;
  for (const p of piecesOf(list)) {
    const lim = best + p.half;
    if (Math.abs(x - p.mx) - p.hx > lim || Math.abs(y - p.my) - p.hy > lim) continue;
    const k = Math.max(0, Math.min(1, ((x - p.ax) * p.dx + (y - p.ay) * p.dy) / p.n));
    best = Math.min(best, Math.hypot(x - p.ax - p.dx * k, y - p.ay - p.dy * k) - p.half);
  }
  return best;
};
export const roadEdge = (plan: GrowPlan, x: number, y: number): number => lineEdge(plan.roads, x, y);
const streets = new WeakMap<GrowPlan, Way[]>();
/** Distance to the nearest paved street, or to a paved square. */
export const pavedEdge = (plan: GrowPlan, x: number, y: number): number => {
  let list = streets.get(plan);
  if (!list) streets.set(plan, (list = plan.roads.filter((r) => r.paved)));
  let best = list.length ? lineEdge(list, x, y) : 99;
  for (const w of plan.worn ?? []) if (w.paved) best = Math.min(best, (Math.hypot((x - w.x) / w.rx, (y - w.y) / w.ry) - 1) * Math.min(w.rx, w.ry));
  return best;
};
/** Below 0 is ground without grass. */
export const wornEdge = (plan: GrowPlan, x: number, y: number): number => (plan.worn ?? []).reduce((n, w) => Math.min(n, (Math.hypot((x - w.x) / w.rx, (y - w.y) / w.ry) - 1) * Math.min(w.rx, w.ry)), 99);
/** Below 1 is water. */
export const pondEdge = (plan: GrowPlan, x: number, y: number): number => {
  const pond = plan.ponds.reduce((n, p) => Math.min(n, Math.hypot((x - p.x) / p.rx, (y - p.y) / p.ry)), 9);
  // The bank of a river, on the same scale as that of a pond
  return plan.rivers ? Math.min(pond, 1 + lineEdge(plan.rivers, x, y) / 3) : pond;
};
/** How far into the water a place is that can still be waded: from the bank to here. */
export const SHALLOW = 0.76;
const shoals = new WeakMap<GrowPlan, Way[]>();
const isBrook = (plan: GrowPlan, x: number, y: number): boolean => {
  let list = shoals.get(plan);
  if (!list) shoals.set(plan, (list = (plan.rivers ?? []).filter((r) => r.shoal)));
  return list.length > 0 && lineEdge(list, x, y) < 0.4;
};
export const isFord = (plan: GrowPlan, x: number, y: number): boolean => isBrook(plan, x, y) || (plan.fords ?? []).some((f) => Math.hypot(x - f.x, y - f.y) < f.r);
/** Above 0 is inside a field. */
export const fieldEdge = (plan: GrowPlan, x: number, y: number): number => (plan.fields ?? []).reduce((n, f) => Math.max(n, Math.min(x - f.x, y - f.y, f.x + f.w - x, f.y + f.h - y)), -9);
export const fieldAt = (plan: GrowPlan, x: number, y: number): Field | null => (plan.fields ?? []).find((f) => x > f.x && y > f.y && x < f.x + f.w && y < f.y + f.h) ?? null;
const openness = (plan: GrowPlan, p: Point): number => plan.clearings.reduce((n, c) => Math.min(n, Math.hypot(p.x - c.x, p.y - c.y) - c.r), 99);
/** How high the ground is drawn here, from 0. */
export const hillAt = (plan: GrowPlan, x: number, y: number): number => (plan.hills ?? []).reduce((n, q) => {
  const d = Math.hypot((x - q.x) / q.rx, (y - q.y) / q.ry);
  return d < 1 ? n + q.h * (Math.cos(d * Math.PI) * 0.5 + 0.5) : n;
}, 0);

/** How deep in the old forest a place is: 0 is outside, 1 in the middle of it. */
export const deepAt = (plan: GrowPlan, x: number, y: number): number => (plan.deep ?? []).reduce((n, q) => Math.max(n, 1 - Math.hypot((x - q.x) / q.rx, (y - q.y) / q.ry)), 0);

/** Which kind of wood grows here: 0 is green and gold, 1 is deep rose. */
export const mood = (x: number, y: number, seed: number): number => Math.max(0, Math.min(1, (clouds(x * 0.045 + 7, y * 0.05, seed + 40, 2) - 0.4) * 4));

export function grow(given: MapData): MapData {
  const raw = given.grow;
  if (!raw) return given;
  const plan: GrowPlan = { ...raw, roads: raw.roads.map((r) => (r.bend ? { ...r, points: bend(r.points) } : r)), rivers: raw.rivers?.map((r) => (r.bend ? { ...r, points: bend(r.points) } : r)) };
  const data = { ...given, grow: plan };
  const rng = new Rng(plan.seed);
  const rows: string[] = [];
  const open: boolean[] = [];
  const rose = plan.rose ?? 1;
  const thickness = 0.68 + (1 - (plan.woods ?? 1)) * 0.3;
  for (let y = 0; y < plan.h; y++) {
    let row = '';
    for (let x = 0; x < plan.w; x++) {
      const p = { x: x + 0.5, y: y + 0.5 };
      const rim = Math.min(p.x, p.y, plan.w - p.x, plan.h - p.y);
      const wild = clouds(p.x * 0.16, p.y * 0.16, plan.seed, 3);
      const road = roadEdge(plan, p.x, p.y);
      const clear = openness(plan, p);
      const pond = pondEdge(plan, p.x, p.y);
      const thick = road > 0.8 && fieldEdge(plan, p.x, p.y) < -0.6 && clear > 0.5 && pond > 1.3 && (rim < 2.2 + wild * 4 || wild > (deepAt(plan, p.x, p.y) > 0.04 ? 0.73 : thickness));
      open.push(!thick);
      const wet = pond < 0.94;
      // A bridge, water one can wade through, and water that is too deep
      const shallow = wet && !!plan.fords && (pond > SHALLOW || isFord(plan, p.x, p.y));
      row += thick ? 'T' : wet && plan.rivers && road < 0.2 ? 'q' : shallow ? 'v' : wet ? 'w' : road < 0 ? 'r' : fieldEdge(plan, p.x, p.y) > 0 ? 'y' : 'g';
    }
    rows.push(row);
  }
  const objects: MapObject[] = [...data.objects];
  // Trees keep their distance: they are found by square, or a large forest would take for ever
  const near = new Map<number, Point[]>();
  const key = (x: number, y: number): number => Math.floor(y / 4) * 4096 + Math.floor(x / 4);
  const keep = (x: number, y: number): void => {
    const k = key(x, y);
    const l = near.get(k);
    if (l) l.push({ x, y });
    else near.set(k, [{ x, y }]);
  };
  const houses = data.objects.filter((o) => o.type === 'building' || o.type === 'tower');
  for (const o of data.objects) if (o.type !== 'log') keep(o.x, o.y);
  const crowded = (x: number, y: number, gap: number): boolean => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const t of near.get(key(x + i * 4, y + j * 4)) ?? []) if (Math.hypot(t.x - x, t.y - y) < gap) return true;
    return houses.some((o) => x > o.x - 1 && x < o.x + Number(o.w) + 1 && y > o.y - Number(o.d ?? o.w) - 0.8 && y < o.y + 2.3);
  };
  const put = (type: string, x: number, y: number, gap: number, extra: Record<string, unknown> = {}): void => {
    if (crowded(x, y, gap)) return;
    keep(x, y);
    objects.push({ type, x, y, ...extra });
  };
  const kind = (x: number, y: number): string => {
    if (plan.burnt) {
      const lost = clouds(x * 0.06 + 3, y * 0.07, plan.seed + 61, 2) + rng.range(-0.12, 0.12);
      return lost > 0.44 ? 'charred' : lost > 0.36 ? 'amber' : 'pine';
    }
    // Whole stretches of wood share one colour. Now and then a stranger stands among them.
    const place = rng.chance(0.08) ? rng.next() : clouds(x * 0.075 + 20, y * 0.085, plan.seed + 70, 2);
    if (rose > 0 && mood(x, y, plan.seed) > 1.5 - rose) return rng.chance(0.9) ? 'rose' : 'crimson';
    if (rng.chance(plan.land === 'north' ? 0.4 : 0.1)) return 'pine';
    if (plan.land === 'south') return rng.chance(0.12) ? 'cypress' : rng.chance(0.1) ? 'olive' : place < 0.6 ? 'green' : 'amber';
    return place < 0.46 + (1 - rose) * 0.12 ? 'green' : place < 0.56 + (1 - rose) * 0.1 ? 'amber' : rose > 0.4 ? 'crimson' : 'green';
  };
  // The old forest before everything else: tall trunks, as close as they can stand with somebody between them
  if (plan.deep) {
    const old = (x: number, y: number): string => {
      const k = clouds(x * 0.06 + 4, y * 0.07, plan.seed + 33, 2) + rng.range(-0.1, 0.1);
      return plan.land === 'north' || k > 0.52 ? 'pine' : k < 0.34 ? 'amber' : 'green';
    };
    for (const q of plan.deep) for (let y = q.y - q.ry; y < q.y + q.ry; y += 1.9) for (let x = q.x - q.rx; x < q.x + q.rx; x += 2) {
      const [X, Y] = [x + rng.range(0, 1.6), y + rng.range(0, 1.5)];
      const k = deepAt(plan, X, Y);
      if (k < 0.03 || X < 2 || Y < 2 || X > plan.w - 2 || Y > plan.h - 1 || roadEdge(plan, X, Y) < 0.7 || openness(plan, { x: X, y: Y }) < 0.2 || pondEdge(plan, X, Y) < 1.25) continue;
      put('tree', X, Y, 2.15, { kind: old(X, Y), look: rng.int(0, 2), old: 1 });
      // Their crowns meet: whoever walks here walks under leaves
      if (k > 0.1 && rng.chance(0.62)) objects.push({ type: 'canopy', x: X + rng.range(-1.4, 1.4), y: Y + rng.range(-0.4, 1.2), kind: old(X, Y), look: rng.int(0, 3) });
    }
    for (const q of plan.deep) for (let i = 0; i < q.rx * q.ry * 4; i++) {
      const [x, y] = [q.x + rng.range(-1, 1) * q.rx, q.y + rng.range(-1, 1) * q.ry];
      const k = deepAt(plan, x, y);
      if (k < 0.05 || x < 2 || y < 2 || x > plan.w - 2 || y > plan.h - 2 || roadEdge(plan, x, y) < 0.35 || openness(plan, { x, y }) < -0.5 || pondEdge(plan, x, y) < 1.12 || wornEdge(plan, x, y) < 0.5) continue;
      const roll = rng.next();
      if (roll < 0.56) put(`fern_${rng.int(0, 1)}`, x, y, 0.9);
      else if (roll < 0.66) put('mushroom', x, y, 0.8, { look: rng.int(0, 2) });
      else if (roll < 0.76) put(`moss_rock_${rng.int(0, 1)}`, x, y, 1.7);
      else if (roll < 0.82) put('moss_log', x, y, 2);
      else if (roll < 0.93) put('bush', x, y, 1.5, { kind: 'green', look: rng.int(0, 2) });
      else if (k > 0.2) objects.push({ type: 'shaft', x, y, look: rng.int(0, 2) });
    }
  }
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
    if (fieldEdge(plan, x, y) > -0.5 || roadEdge(plan, x, y) < 1.2 || openness(plan, { x, y }) < 1 || pondEdge(plan, x, y) < 1.35 || wornEdge(plan, x, y) < 0.6) continue;
    const roll = rng.next();
    if (roll < 0.3) put('tree', x, y, 3.4, { kind: kind(x, y), look: rng.int(0, 2) });
    else if (roll < 0.62) put('bush', x, y, 2, { kind: plan.burnt ? (roll < 0.4 ? 'green' : 'ash') : kind(x, y).replace(/pine|cypress/, 'green'), look: rng.int(0, 2) });
    else if (roll < 0.78) put('rock', x, y, 2, { look: rng.int(0, 2) });
    else put('mushroom', x, y, 1, { look: rng.int(0, 2) });
  }
  // Reeds along the water, and stones in it
  if (plan.fords) for (let i = 0; i < plan.w * plan.h * 0.16; i++) {
    const x = rng.range(1, plan.w - 1);
    const y = rng.range(1, plan.h - 1);
    const e = pondEdge(plan, x, y);
    if (e < 0.6 || e > 1.16 || roadEdge(plan, x, y) < 0.8) continue;
    if (e > 0.86 && clouds(x * 0.24, y * 0.24, plan.seed + 15, 2) > 0.46) objects.push({ type: 'tuft', x, y, kind: plan.burnt ? 'ash' : 'reed', look: rng.int(0, 3) });
    else if (e < 0.96 && rng.chance(0.07) && openness(plan, { x, y }) > -4) objects.push({ type: 'rock', x, y, look: rng.int(0, 2), wet: 1 });
  }
  // Tall grass, thickest where the noise says so
  for (let i = 0; i < plan.w * plan.h * 0.62; i++) {
    const x = rng.range(1, plan.w - 1);
    const y = rng.range(1, plan.h - 1);
    if (roadEdge(plan, x, y) < 0.35 || pondEdge(plan, x, y) < 1.05 || wornEdge(plan, x, y) < 0.2) continue;
    const crop = fieldEdge(plan, x, y);
    if (crop > 0.3) {
      if (!plan.burnt) continue;
      // What is left of the harvest
      if (clouds(x * 0.2, y * 0.2, plan.seed + 44, 2) > 0.5) objects.push({ type: 'tuft', x, y, kind: rng.chance(0.75) ? 'gold' : 'ash', look: rng.int(0, 3) });
      continue;
    }
    if (openness(plan, { x, y }) < -2 && !rng.chance(plan.worn ? 0.35 : 0)) continue;
    if (clouds(x * 0.3, y * 0.3, plan.seed + 5, 2) < (plan.burnt ? 0.6 : 0.52)) continue;
    const flowers = clouds(x * 0.22 + 9, y * 0.22, plan.seed + 90, 2) > 0.62 && rng.chance(0.5);
    objects.push({ type: 'tuft', x, y, kind: plan.burnt ? (rng.chance(0.45) ? 'ash' : rng.chance(0.5) ? 'gold' : 'green') : flowers ? (rose < 0.5 && rng.chance(0.6) ? 'poppy' : 'lupin') : rose > 0 && mood(x, y, plan.seed) > 0.5 && rose > 0.5 ? 'rose' : hash2(Math.floor(x), Math.floor(y), 3) > 0.45 ? 'green' : 'gold', look: rng.int(0, 3) });
  }
  // Standing corn, row by row, so the wind can run through it
  if (!plan.burnt) for (const f of plan.fields ?? []) {
    if (f.crop !== 'wheat') continue;
    for (let y = f.y + 0.5; y < f.y + f.h - 0.3; y += 0.72) for (let x = f.x + 0.5; x < f.x + f.w - 0.3; x += 0.68) objects.push({ type: 'tuft', x: x + rng.range(-0.16, 0.16), y: y + rng.range(-0.1, 0.1), kind: rng.chance(0.03) ? 'poppy' : 'wheat', look: rng.int(0, 3) });
  }
  return { ...data, rows, objects };
}
