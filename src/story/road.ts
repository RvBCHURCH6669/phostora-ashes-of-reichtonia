import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import type { World } from '../combat/world';
import type { Actor } from '../entities/actor';
import { Soldier } from '../entities/allies';
import { Feet } from '../entities/brains';
import { Grid } from '../world/grid';
import { inSight, Unstuck } from './follow';

/** A road as one line, measured in metres from where it begins. */
export class Road {
  private readonly at0: number[] = [0];
  readonly length: number;
  constructor(readonly points: readonly Point[]) {
    for (let i = 1; i < points.length; i++) this.at0.push(this.at0[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y));
    this.length = this.at0.at(-1)!;
  }
  /** The place `s` metres along the road, `side` metres to the right of its middle, and the way it goes there. */
  at(s: number, side = 0): Point & { angle: number } {
    let i = 1;
    while (i < this.points.length - 1 && this.at0[i]! < s) i++;
    const [a, b] = [this.points[i - 1]!, this.points[i]!];
    const k = (s - this.at0[i - 1]!) / (this.at0[i]! - this.at0[i - 1]! || 1);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    return { x: a.x + (b.x - a.x) * k - Math.sin(angle) * side, y: a.y + (b.y - a.y) * k + Math.cos(angle) * side, angle };
  }
  /** How far along the road the closest place is, and how far away the road is. */
  near(p: Point): { s: number; off: number } {
    let best = { s: 0, off: Infinity };
    for (let i = 1; i < this.points.length; i++) {
      const [a, b] = [this.points[i - 1]!, this.points[i]!];
      const l = this.at0[i]! - this.at0[i - 1]!;
      const k = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (l * l || 1)));
      const off = Math.hypot(p.x - a.x - (b.x - a.x) * k, p.y - a.y - (b.y - a.y) * k);
      if (off < best.off) best = { s: this.at0[i - 1]! + k * l, off };
    }
    return best;
  }
}

interface Walker {
  a: Actor;
  /** How far behind the head of the column, and how far beside the middle of the road. */
  back: number;
  side: number;
  feet: Feet;
  step: string;
  /** The way around whatever stands between them and their place, and when it was looked for. */
  path: Point[];
  when: number;
}

/** Everybody who travels together: wagons, those who walk beside them, and those who keep watch. */
export class Column {
  /** How far along the road its head has come. */
  s: number;
  moving = false;
  /** How hard the road shakes those who sit on the wagons, from 0 to 1. */
  jolt = 0;
  halted = false;
  readonly walkers: Walker[] = [];
  readonly wagons: Walker[] = [];
  private readonly riders: { a: Actor; wagon: Actor; along: number; across: number }[] = [];
  readonly stuck: Unstuck;
  private grid: Grid | null = null;
  constructor(private readonly w: World, readonly road: Road, start: number) {
    this.s = start;
    this.stuck = new Unstuck(w);
  }
  /** Looks for a way around the houses, not more than once a second for each of them. */
  private way(m: Walker, to: Point): Point {
    const { w } = this;
    if (w.time - m.when > 1.2) {
      m.when = w.time;
      this.grid ??= new Grid(w.map);
      m.path = this.grid.path(m.a, to);
    }
    while (m.path.length > 1 && Math.hypot(m.path[0]!.x - m.a.x, m.path[0]!.y - m.a.y) < 0.7) m.path.shift();
    return m.path[0] ?? to;
  }
  /** A place on the road that the player cannot see, as close to somebody's own place as possible. */
  private unseen(m: Walker): Point | null {
    for (let d = 0; d < 46; d += 2) {
      const s = this.s - m.back - d;
      if (s < 0) return null;
      const p = this.road.at(s, m.side);
      if (!inSight(this.w, p)) return p;
    }
    return null;
  }
  /** Is anybody of the column closer to this place than `r` metres? */
  near(p: Point, r: number): boolean {
    return [...this.wagons, ...this.walkers].some((m) => m.a.alive && !m.a.gone && Math.hypot(m.a.x - p.x, m.a.y - p.y) < r);
  }

  /** Puts somebody into the column, straight to their place unless they have to walk there. */
  add(a: Actor, back: number, side: number, here = false, step = 'walk'): Actor {
    if (!(a.brain instanceof Soldier)) a.brain = null;
    a.ghost = !(a.brain instanceof Soldier);
    const m: Walker = { a, back, side, feet: new Feet(), step, path: [], when: -9 };
    (a.kind === 'wagon' ? this.wagons : this.walkers).push(m);
    if (!here) {
      const p = this.road.at(this.s - back, side);
      a.put(p.x, p.y);
      a.angle = p.angle;
    }
    return a;
  }
  private lift(m: Walker): void {
    const p = this.unseen(m);
    if (p) m.a.put(p.x, p.y);
  }
  seat(a: Actor, wagon: Actor, along: number, across: number, clip = 'sit'): Actor {
    a.brain = null;
    a.riding = { ship: wagon, u: 0, v: 0, high: 0.64 };
    a.play(clip, 0.6);
    this.riders.push({ a, wagon, along, across });
    return a;
  }

  /** Everybody is `s` metres along the road at once. Only for moments in which nobody looks at them. */
  jump(s: number): void {
    this.s = s;
    for (const m of [...this.wagons, ...this.walkers]) {
      const p = this.road.at(Math.max(0, s - m.back), m.side);
      m.a.put(p.x, p.y);
      m.a.angle = p.angle;
    }
  }
  /** One step. `goal` is how far along the road its head should be. Whoever is far behind hurries. */
  tick(goal: number, given: number): void {
    const pace = given * (goal - this.s > 12 ? 1.45 : 1);
    const step = this.halted ? 0 : Math.max(0, Math.min(pace * TICK, goal - this.s));
    this.s += step;
    this.moving = step > pace * TICK * 0.2;
    for (const m of this.wagons) {
      // Wagons roll: they never leave the line of the road
      const p = this.road.at(this.s - m.back, m.side);
      const far = Math.hypot(p.x - m.a.x, p.y - m.a.y);
      const v = Math.min(pace * 1.25, far * 8);
      const angle = Math.atan2(p.y - m.a.y, p.x - m.a.x);
      // Nothing holds a wagon up: the road is theirs, and whatever lies on it is pushed aside
      m.a.wx = m.a.wy = 0;
      m.a.x += Math.cos(angle) * v * TICK;
      m.a.y += Math.sin(angle) * v * TICK;
      m.a.angle = p.angle;
      m.a.play(v > 0.3 ? 'walk' : 'idle', Math.max(0.6, v / 3));
    }
    for (const m of this.walkers) {
      const { a } = m;
      if (!a.alive || a.led) continue;
      const p = this.road.at(this.s - m.back, m.side);
      const far = Math.hypot(p.x - a.x, p.y - a.y);
      if (a.brain instanceof Soldier) {
        // Too far away to fight for a place in the line: this one is on the way back to it
        a.brain.post = far > a.brain.leash + 2.5 ? this.way(m, p) : p;
        if (far > a.brain.leash + 2.5) this.stuck.watch(a, () => (m.when = -9), () => this.unseen(m));
        else this.stuck.forget(a);
        if (far > 24 && !inSight(this.w, a)) this.lift(m);
        continue;
      }
      if (far < (this.moving ? 0.3 : 0.7)) {
        a.wx = a.wy = 0;
        a.angle += Math.atan2(Math.sin(p.angle - a.angle), Math.cos(p.angle - a.angle)) * 0.1;
        a.play('idle', 0.8);
        continue;
      }
      const v = Math.min(pace * 1.35, 0.6 + far * 2.2);
      const to = far > 3 ? this.way(m, p) : p;
      const angle = Math.atan2(to.y - a.y, to.x - a.x);
      a.wx = Math.cos(angle) * v;
      a.wy = Math.sin(angle) * v;
      if (far > 2) {
        m.feet.steer(a);
        this.stuck.watch(a, () => (m.when = -9), () => this.unseen(m));
      } else this.stuck.forget(a);
      a.angle = Math.atan2(a.wy, a.wx);
      a.play(m.step, v / (m.step === 'limp' ? 1.8 : 3));
      // Whoever was left far behind catches up while nobody is looking
      if (far > 20 && !inSight(this.w, a)) this.lift(m);
    }
    for (const r of this.riders) {
      const seat = r.a.riding!;
      const c = Math.cos(r.wagon.angle);
      const n = Math.sin(r.wagon.angle);
      seat.u = c * r.along - n * r.across;
      seat.v = -(n * r.along + c * r.across) - 0.06;
      seat.high = 0.64 + (this.jolt ? Math.abs(Math.sin(this.w.time * 15 + r.along * 5)) * 0.13 * this.jolt : 0);
      r.a.angle = r.wagon.angle;
    }
  }
}
