import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import type { World } from '../combat/world';
import type { Actor } from '../entities/actor';
import { Soldier } from '../entities/allies';
import { Feet } from '../entities/brains';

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
}

/** Everybody who travels together: wagons, those who walk beside them, and those who keep watch. */
export class Column {
  /** How far along the road its head has come. */
  s: number;
  moving = false;
  halted = false;
  readonly walkers: Walker[] = [];
  readonly wagons: Walker[] = [];
  private readonly riders: { a: Actor; wagon: Actor; along: number; across: number }[] = [];
  constructor(private readonly w: World, readonly road: Road, start: number) {
    this.s = start;
  }

  /** Puts somebody into the column, straight to their place unless they have to walk there. */
  add(a: Actor, back: number, side: number, here = false, step = 'walk'): Actor {
    if (!(a.brain instanceof Soldier)) a.brain = null;
    a.ghost = !(a.brain instanceof Soldier);
    const m = { a, back, side, feet: new Feet(), step };
    (a.kind === 'wagon' ? this.wagons : this.walkers).push(m);
    if (!here) {
      const p = this.road.at(this.s - back, side);
      a.put(p.x, p.y);
      a.angle = p.angle;
    }
    return a;
  }
  seat(a: Actor, wagon: Actor, along: number, across: number, clip = 'sit'): Actor {
    a.brain = null;
    a.riding = { ship: wagon, u: 0, v: 0, high: 0.64 };
    a.play(clip, 0.6);
    this.riders.push({ a, wagon, along, across });
    return a;
  }

  /** One step. `goal` is how far along the road its head should be. */
  tick(goal: number, pace: number): void {
    const step = this.halted ? 0 : Math.max(0, Math.min(pace * TICK, goal - this.s));
    this.s += step;
    this.moving = step > pace * TICK * 0.2;
    for (const m of this.wagons) {
      // Wagons roll: they never leave the line of the road
      const p = this.road.at(this.s - m.back, m.side);
      const far = Math.hypot(p.x - m.a.x, p.y - m.a.y);
      const v = Math.min(pace * 1.25, far * 8);
      const angle = Math.atan2(p.y - m.a.y, p.x - m.a.x);
      m.a.wx = Math.cos(angle) * v;
      m.a.wy = Math.sin(angle) * v;
      m.a.angle = p.angle;
      m.a.play(v > 0.3 ? 'walk' : 'idle', Math.max(0.6, v / 3));
    }
    for (const m of this.walkers) {
      const { a } = m;
      if (!a.alive || a.led) continue;
      const p = this.road.at(this.s - m.back, m.side);
      if (a.brain instanceof Soldier) {
        a.brain.post = p;
        continue;
      }
      const far = Math.hypot(p.x - a.x, p.y - a.y);
      if (far < (this.moving ? 0.3 : 0.7)) {
        a.wx = a.wy = 0;
        a.angle += Math.atan2(Math.sin(p.angle - a.angle), Math.cos(p.angle - a.angle)) * 0.1;
        a.play('idle', 0.8);
        continue;
      }
      const v = Math.min(pace * 1.35, 0.6 + far * 2.2);
      const angle = Math.atan2(p.y - a.y, p.x - a.x);
      a.wx = Math.cos(angle) * v;
      a.wy = Math.sin(angle) * v;
      if (far > 2) m.feet.steer(a);
      a.angle = Math.atan2(a.wy, a.wx);
      a.play(m.step, v / (m.step === 'limp' ? 1.8 : 3));
      // Whoever was left far behind catches up while nobody is looking
      if (far > 20 && Math.hypot(a.x - this.w.hero.x, a.y - this.w.hero.y) > 18) a.put(p.x, p.y);
    }
    for (const r of this.riders) {
      const seat = r.a.riding!;
      const c = Math.cos(r.wagon.angle);
      const n = Math.sin(r.wagon.angle);
      seat.u = c * r.along - n * r.across;
      seat.v = -(n * r.along + c * r.across) - 0.06;
      r.a.angle = r.wagon.angle;
    }
  }
}
