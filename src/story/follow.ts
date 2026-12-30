import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import type { World } from '../combat/world';
import type { Actor } from '../entities/actor';
import { Feet } from '../entities/brains';
import { Grid } from '../world/grid';
import type { Script, Story } from './story';

/** After so many seconds without getting anywhere: a push, a new way, and the last resort. */
const PUSH = 3;
const AGAIN = 4.6;
const CARRY = 6.2;
/** Somebody who is still in the picture is only moved when nothing else has helped for this long. */
const ANYWAY = 11;

/** Can the player see this place right now? */
export function inSight(w: World, p: Point): boolean {
  const eye = w.lookAt ?? w.hero;
  return Math.abs(p.x - eye.x) < 18 && Math.abs(p.y - eye.y) < 13;
}

interface Still {
  x: number;
  y: number;
  since: number;
  level: number;
}

/** Watches those who want to get somewhere. Whoever does not move gets a push, then a new way, then a lift. */
export class Unstuck {
  private readonly at = new Map<Actor, Still>();
  /** How often each kind of help was needed. My own tests read this. */
  readonly helped = { push: 0, way: 0, lift: 0 };
  constructor(private readonly w: World) {}

  forget(a: Actor): void {
    const m = this.at.get(a);
    if (m?.level) a.gliding = false;
    this.at.delete(a);
  }
  /** Call this with every step for whoever wants to walk. `home` is a place where they may appear unseen. */
  watch(a: Actor, again: () => void, home: () => Point | null): void {
    const { time } = this.w;
    const m = this.at.get(a);
    if (!m || Math.hypot(a.x - m.x, a.y - m.y) > 0.8) {
      if (m?.level) a.gliding = false;
      this.at.set(a, { x: a.x, y: a.y, since: time, level: 0 });
      return;
    }
    const still = time - m.since;
    if (m.level === 0 && still > PUSH) {
      // Over the rock, out of the crowd
      m.level = 1;
      this.helped.push++;
      a.gliding = true;
      const angle = this.w.rng.range(-0.9, 0.9) + Math.atan2(a.wy, a.wx);
      a.kx += Math.cos(angle) * 5;
      a.ky += Math.sin(angle) * 5;
    } else if (m.level === 1 && still > AGAIN) {
      m.level = 2;
      this.helped.way++;
      a.gliding = false;
      again();
    } else if (m.level === 2 && still > CARRY && (!inSight(this.w, a) || still > ANYWAY)) {
      const p = home();
      if (!p) return;
      this.helped.lift++;
      a.gliding = false;
      a.put(p.x, p.y);
      this.at.delete(a);
      again();
    }
  }
}

/** Takes people from wherever they are to a place, by the best way. Everybody arrives. */
export class Guide {
  readonly stuck: Unstuck;
  private grid: Grid;
  constructor(private readonly s: Story) {
    this.stuck = new Unstuck(s.world);
    this.grid = new Grid(s.world.map);
  }
  /** Something new stands in the way. */
  look(): void {
    this.grid = new Grid(this.s.world.map);
  }
  /** `home` is where somebody appears who cannot get there on their own, for example at the end of the column. */
  *walk(a: Actor, to: Point, speed: number, home: () => Point | null = () => to, near = 0.5): Script {
    const { s, stuck } = this;
    let path = this.grid.path(a, to);
    const feet = new Feet();
    a.brain = null;
    a.led = true;
    while (a.alive && !a.gone && Math.hypot(to.x - a.x, to.y - a.y) > near) {
      if (s.skipped) {
        a.put(to.x, to.y);
        break;
      }
      const p = path[0] ?? to;
      const d = Math.hypot(p.x - a.x, p.y - a.y);
      if (path.length > 1 && d < 0.6) {
        path.shift();
        continue;
      }
      const angle = Math.atan2(p.y - a.y, p.x - a.x);
      const v = path.length > 1 ? speed : Math.min(speed, d * 6 + 0.4);
      a.wx = Math.cos(angle) * v;
      a.wy = Math.sin(angle) * v;
      feet.steer(a);
      a.angle += Math.atan2(Math.sin(angle - a.angle), Math.cos(angle - a.angle)) * Math.min(1, TICK * 10);
      a.play('walk', speed / 3.2);
      stuck.watch(a, () => (path = this.grid.path(a, to)), home);
      yield;
    }
    stuck.forget(a);
    a.led = false;
    a.wx = a.wy = 0;
    if (a.alive) a.play('idle');
    if (s.skipped) yield;
  }
}
