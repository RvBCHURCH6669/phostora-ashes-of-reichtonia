import type { Point } from '../core/settings';

/** A wall that runs around the city, with a walk on top. Angles are in degrees: 0 is east, 90 is south. */
export interface RingWall {
  id: string;
  name: string;
  from: number;
  to: number;
  high: number;
  /** Metres between two towers along the wall, or 0 for none. */
  towers: number;
  gates: number[];
  stairs: number[];
}
export interface Ring {
  id: string;
  name: string;
  from: number;
  to: number;
  road: number;
  /** Where the first border between two sections lies. */
  turn: number;
  sections: { id: string; name: string; line: string; work: string }[];
}
export interface FortPlan {
  center: number[];
  rings: Ring[];
  walls: RingWall[];
  spurs: { wide: number; high: number; gate: number };
  /** How wide the gates in the ring walls are. */
  gate: number;
  mound: { r: number; high: number; ramp: number; long: number };
}
/** A short wall between two sections of a ring. It ties the ring walls together. */
export interface Spur {
  ring: string;
  a: number;
  from: number;
  to: number;
  half: number;
  /** Height of the walk at its inner and outer end, and in between. */
  low: number;
  inner: number;
  outer: number;
  gate: { at: number; half: number };
  /** The wall runs straight up the picture here, where a bridge would hide the gate below it. So there is none. */
  open: boolean;
}
interface Stair {
  wall: RingWall;
  /** The angle of its upper end, and which way it goes down: 1 is clockwise on the map. */
  a: number;
  dir: 1 | -1;
  long: number;
  wide: number;
}
/** What is under a pair of feet. */
export type Ground = 'open' | 'wall' | 'stair' | 'mound';

const TAU = Math.PI * 2;
const LANDING = 1.5;
const RAD = Math.PI / 180;
/** The way from one angle to another, the short way round: -π to π. */
export const swing = (from: number, to: number): number => {
  const d = (to - from) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};

/**
 * The walls of a round city: three great rings and a low one between them, tied together by spurs, with gates to walk
 * through and walks to walk on. People can stand on a gate while others pass below, so every place that belongs to a
 * gate has two heights.
 */
export class Fort {
  readonly cx: number;
  readonly cy: number;
  readonly walls: RingWall[];
  readonly rings: Ring[];
  readonly spurs: Spur[] = [];
  readonly stairs: Stair[] = [];
  /** Gates that are blocked, as "wall:bearing". Nobody gets through, on foot or by following somebody. */
  readonly shut = new Set<string>();
  /** Rings the demons hold. The walls that lead into them are cut off as well. */
  readonly lost = new Set<string>();
  constructor(readonly plan: FortPlan) {
    this.cx = plan.center[0]!;
    this.cy = plan.center[1]!;
    this.walls = plan.walls;
    this.rings = plan.rings;
    this.half = Math.ceil(plan.walls[0]!.to) + 6;
    this.near = new Uint8Array((this.half * 2) ** 2);
    for (const ring of plan.rings) {
      const n = ring.sections.length;
      if (n < 2) continue;
      const outside = plan.walls.find((w) => w.from === ring.to)!;
      const inside = plan.walls.find((w) => w.to === ring.from)!;
      for (let i = 0; i < n; i++) {
        const mid = (ring.from + ring.to) / 2;
        // The gate lies on the ring road
        this.spurs.push({ ring: ring.id, a: ((ring.turn + (i * 360) / n) % 360) * RAD, from: ring.from, to: ring.to, half: plan.spurs.wide / 2, low: plan.spurs.high, inner: inside.high, outer: outside.high, gate: { at: ring.road || mid, half: plan.spurs.gate / 2 }, open: Math.abs(Math.cos(((ring.turn + (i * 360) / n) % 360) * RAD)) < 0.3 });
      }
    }
    for (const wall of plan.walls) for (const a of wall.stairs) {
      const at = wall.gates.includes(a);
      // Beside a gate they begin where the gatehouse ends
      const off = at ? (plan.gate / 2 + 3.4) / wall.from : 0;
      this.stairs.push({ wall, a: a * RAD + off, dir: 1, long: wall.high * 2, wide: 1.7 });
      if (at) this.stairs.push({ wall, a: a * RAD - off, dir: -1, long: wall.high * 2, wide: 1.7 });
    }
  }

  polar(x: number, y: number): { r: number; a: number } {
    return { r: Math.hypot(x - this.cx, y - this.cy), a: Math.atan2(y - this.cy, x - this.cx) };
  }
  at(r: number, a: number): Point {
    return { x: this.cx + Math.cos(a) * r, y: this.cy + Math.sin(a) * r };
  }

  /** Remembers for every square metre whether anything of the walls is near it: 0 not asked yet, 1 nothing, 2 something. Most of a city is street. */
  private readonly near: Uint8Array;
  private readonly half: number;
  /** Is there no wall, no stair and no hill within reach of this place? */
  plain(x: number, y: number): boolean {
    const i = Math.floor(x - this.cx) + this.half;
    const j = Math.floor(y - this.cy) + this.half;
    const n = this.half * 2;
    if (i < 0 || j < 0 || i >= n || j >= n) return true;
    const at = j * n + i;
    if (!this.near[at]) {
      const [mx, my] = [this.cx - this.half + i + 0.5, this.cy - this.half + j + 0.5];
      const M = this.plan.mound;
      this.near[at] = this.gap(mx, my, true, true) > 3 && Math.hypot(mx - this.cx, my - this.cy) > M.r + M.long + 3 ? 1 : 2;
    }
    return this.near[at] === 1;
  }

  /** How far a place is from the nearest wall: less than zero inside one. `above` is for those on the walk, for whom gates are not holes. `shut` closes every gate, also those that have no arch over them. */
  gap(x: number, y: number, above = false, shut = false): number {
    const { r, a } = this.polar(x, y);
    let best = 99;
    for (const w of this.walls) {
      let d = Math.max(w.from - r, r - w.to);
      if (d > 6 && d >= best) continue;
      if (!above) for (const g of w.gates) if (!this.shut.has(`${w.id}:${g}`)) d = Math.max(d, this.plan.gate / 2 - Math.abs(swing(g * RAD, a)) * r);
      if (d < best) best = d;
    }
    for (const s of this.spurs) {
      if (r < s.from - 6 || r > s.to + 6 || (above && !shut && this.lost.has(s.ring))) continue;
      const t = Math.abs(swing(s.a, a)) * r;
      let d = Math.max(t - s.half, s.from - 0.5 - r, r - s.to - 0.5);
      if (!shut && (!above || s.open)) d = Math.max(d, s.gate.half - Math.abs(r - s.gate.at));
      if (d < best) best = d;
    }
    return best;
  }
  stairAt(r: number, a: number): { h: number; k: number } | null {
    for (const s of this.stairs) {
      if (r < s.wall.from - s.wide || r > s.wall.from + 0.3) continue;
      const t = swing(s.a, a) * r * s.dir;
      if (t < 0 || t > s.long) continue;
      // A landing at the top, wide enough to step across to the walk
      return { h: s.wall.high * Math.min(1, 1 - (t - LANDING) / (s.long - LANDING)), k: t / s.long };
    }
    return null;
  }
  /** The height of the walk on the wall that is here, or -1. */
  walk(r: number, a: number): number {
    for (const w of this.walls) if (r >= w.from && r <= w.to) return w.high;
    for (const s of this.spurs) {
      if (r < s.from || r > s.to || Math.abs(swing(s.a, a)) * r > s.half) continue;
      // Both ends climb to the ring walls
      const k = Math.min(1, (r - s.from) / 3.4);
      const q = Math.min(1, (s.to - r) / 3.4);
      return s.low + (s.inner - s.low) * (1 - k) + (s.outer - s.low) * (1 - q);
    }
    return -1;
  }
  /** Is this place inside the opening of a gate? */
  under(x: number, y: number): boolean {
    return this.gap(x, y, true) < 0 && this.gap(x, y) >= 0;
  }
  /** How high the ground is for somebody who is at height `z` now. */
  rise(x: number, y: number, z = 0): number {
    if (this.plain(x, y)) return 0;
    const { r, a } = this.polar(x, y);
    const M = this.plan.mound;
    if (r < M.r) return M.high;
    if (r < M.r + M.long && Math.abs(swing(Math.PI / 2, a)) * r < M.ramp / 2) return M.high * (1 - (r - M.r) / M.long);
    if (r > this.walls[0]!.to + 1) return 0;
    const h = this.walk(r, a);
    if (h >= 0) {
      // A gate: whoever comes along the street walks through, whoever comes along the wall walks over it
      if (this.gap(x, y) >= 0) return z > h * 0.55 ? h : 0;
      return h;
    }
    return this.stairAt(r, a)?.h ?? 0;
  }
  kind(x: number, y: number): Ground {
    const { r, a } = this.polar(x, y);
    const M = this.plan.mound;
    if (r < M.r + M.long) return r < M.r || Math.abs(swing(Math.PI / 2, a)) * r < M.ramp / 2 ? 'mound' : 'open';
    if (this.gap(x, y) < 0) return 'wall';
    return this.stairAt(r, a) ? 'stair' : 'open';
  }
  /** Keeps a body out of the walls, or on top of them. Returns true if it touched something. */
  collide(p: Point & { z?: number }, r: number): boolean {
    if (r < 2.2 && this.plain(p.x, p.y)) return false;
    const z = p.z ?? 0;
    const q = this.polar(p.x, p.y);
    const M = this.plan.mound;
    if (q.r < M.r + M.long + 2) return this.hill(p, q, r, z);
    if (this.stairAt(q.r, q.a)) return false;
    const top = z > 1.1;
    const d = this.gap(p.x, p.y, top);
    if (top ? d < -r * 0.7 : d > r) return false;
    if (Math.abs(d) > 5) return false;
    // Straight away from the wall, or back onto it
    const e = 0.05;
    const gx = (this.gap(p.x + e, p.y, top) - this.gap(p.x - e, p.y, top)) / (2 * e);
    const gy = (this.gap(p.x, p.y + e, top) - this.gap(p.x, p.y - e, top)) / (2 * e);
    const n = Math.hypot(gx, gy);
    if (n < 0.2) return false;
    const push = top ? -(d + r * 0.7) : r - d;
    // Up there the stairs are the way out: nobody is held back from them
    if (top && this.stairAt(this.polar(p.x + (gx / n) * 0.6, p.y + (gy / n) * 0.6).r, this.polar(p.x + (gx / n) * 0.6, p.y + (gy / n) * 0.6).a)) return false;
    p.x += (gx / n) * push;
    p.y += (gy / n) * push;
    return true;
  }
  private hill(p: Point, q: { r: number; a: number }, r: number, z: number): boolean {
    const M = this.plan.mound;
    const ramp = Math.abs(swing(Math.PI / 2, q.a)) * q.r < M.ramp / 2;
    if (ramp && q.r > M.r - 1) return false;
    const up = z > M.high * 0.5;
    if (up ? q.r <= M.r - r * 0.5 : q.r >= M.r + r) return false;
    const to = up ? M.r - r * 0.5 : M.r + r;
    p.x = this.cx + Math.cos(q.a) * to;
    p.y = this.cy + Math.sin(q.a) * to;
    return true;
  }

  /** In which section somebody is. Walls belong to nobody. */
  section(x: number, y: number): { ring: Ring; index: number; section: Ring['sections'][number] } | null {
    const { r, a } = this.polar(x, y);
    const ring = this.rings.find((q) => r >= q.from && r < q.to);
    if (!ring) return null;
    const n = ring.sections.length;
    // The first section lies in the south, where the road comes in, and the others follow clockwise
    const deg = (((a / RAD - 90 + 180 / n) % 360) + 360) % 360;
    const index = Math.floor(deg / (360 / n)) % n;
    return { ring, index, section: ring.sections[index]! };
  }
  /** The middle of a section, as an angle. */
  bearing(ring: Ring, index: number): number {
    return (90 + (index * 360) / ring.sections.length) * RAD;
  }
}
