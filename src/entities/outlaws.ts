import { STRIKE, WINDUP } from '../art/skeleton';
import json from '../../data/outlaws.json';
import type { EnemyData } from '../core/data';
import { TICK } from '../core/loop';
import type { Rng } from '../core/rng';
import { pair } from '../core/storyData';
import type { World } from '../combat/world';
import type { Actor } from './actor';
import { ahead, fair, Feet, hurry, LEGION, prey, toward, turn, walk } from './brains';
import { LineBrain, Scripted, type Script } from './legion';

/** The numbers of data/outlaws.json. */
export const outlaws = json;

/** Keeps its distance, draws where everybody can see it, and backs away from whoever comes too close. */
class ArcherBrain extends Scripted {
  private readonly feet = new Feet();
  private side = this.rng.chance(0.5) ? 1 : -1;
  striking = false;
  protected override reset(): void {
    this.striking = false;
  }
  protected *life(self: Actor, world: World): Script {
    const A = json.archer;
    const { d } = this;
    const t = prey(self, world);
    if (!t || !world.notice(self, t)) {
      self.play('idle');
      yield;
      return;
    }
    self.mark = t;
    const gap = t.gap(self.x, self.y);
    const sees = world.map.clearPath(self, t);
    if (!sees || gap > A.range) {
      walk(self, world, t, d.speed);
      this.feet.steer(self);
      self.play('walk', d.speed / 3.2);
      yield;
      return;
    }
    // Finds a good place first, for a moment
    let left = this.rng.range(...pair(A.every)) * 0.6;
    while ((left -= TICK) > 0) {
      const n = prey(self, world);
      if (!n) return;
      const g = n.gap(self.x, self.y);
      const at = toward(self, n);
      if (g < A.near || Math.abs(g - A.keep) > 1.6) {
        const away = g < A.keep ? at + Math.PI + this.side * 0.6 : at + this.side * 0.3;
        walk(self, world, { x: self.x + Math.cos(away) * 3, y: self.y + Math.sin(away) * 3 }, d.speed * (g < A.near ? 1.1 : 0.7), false);
        this.feet.steer(self);
        turn(self, at, 8);
        self.play('walk', 0.9);
      } else {
        turn(self, at, 6);
        self.play('idle');
      }
      yield;
    }
    if (world.striking >= world.level.attackers + 1) return;
    this.striking = true;
    self.play('attack', 1, true);
    world.warn({ shape: 'lane', x: self.x, y: self.y, angle: self.angle, length: A.range, width: 0.3, windup: d.windup, damage: 0, owner: self });
    const lane = world.warnings.at(-1)!;
    yield* this.wait(d.windup, (rest) => {
      const n = prey(self, world);
      if (n && rest > 0.22) turn(self, ahead(d, self, n, rest + n.gap(self.x, self.y) / A.speed), 6);
      Object.assign(lane, { angle: self.angle, x: self.x, y: self.y });
      self.clipT = Math.min(self.clipT, WINDUP);
      self.flush = 1 - rest / d.windup;
    });
    self.flush = 0;
    this.striking = false;
    const a = self.angle;
    const [x, y] = [self.x + Math.cos(a) * 0.5, self.y + Math.sin(a) * 0.5];
    world.shots.push({ kind: 'arrow', element: 'blow', spell: null, x, y, px: x, py: y, vx: Math.cos(a) * A.speed, vy: Math.sin(a) * A.speed, left: A.range / A.speed + 0.1, damage: d.damage, knock: 2, by: self, team: 'demon', blast: 0, big: false });
    world.emit({ type: 'shoot', x, y, angle: a, kind: 'arrow', element: 'blow' });
    this.side = -this.side;
    yield* this.wait(d.recover, () => self.play('idle'));
  }
}

/** Something heavy: comes slowly, and strikes the ground, or everything in front of it. A bear gets angry when it is hurt. */
class SlamBrain extends Scripted {
  private readonly feet = new Feet();
  private angry = false;
  private get own(): (typeof json.slam)['bear'] {
    return (json.slam as Record<string, (typeof json.slam)['bear']>)[this.d.id] ?? json.slam.bear;
  }
  protected override always(self: Actor, world: World): void {
    if (this.angry || !this.own.rage || self.hp > self.maxHp * this.own.rage) return;
    this.angry = true;
    self.play('windup', 1, true);
    world.emit({ type: 'roar', actor: self });
    world.emit({ type: 'shake', power: 2.5 });
  }
  protected *life(self: Actor, world: World): Script {
    const { d, own } = this;
    const t = prey(self, world);
    if (!t || !world.notice(self, t)) {
      self.play('idle');
      yield;
      return;
    }
    self.mark = t;
    const haste = this.angry ? 1.3 : 1;
    const far = t.gap(self.x, self.y);
    if (far > own.ahead + own.radius * 0.6) {
      walk(self, world, t, d.speed * haste * hurry(d, far));
      if (far > 1.8) this.feet.steer(self);
      self.play(far > 5 && d.length ? 'run' : 'walk', (d.speed * haste) / 3);
      yield;
      return;
    }
    self.angle = toward(self, t);
    const wide = this.rng.chance(own.sweep);
    const time = d.windup / (this.angry ? 1.15 : 1);
    if (wide) world.warn({ shape: 'cone', x: self.x, y: self.y, angle: self.angle, length: own.sweepReach, spread: own.sweepSpread, windup: time * 0.82, damage: d.damage * 0.8, knock: 6, owner: self, unblockable: false, land: (w) => w.emit({ type: 'swing', actor: self, angle: self.angle, dir: 1, reach: own.sweepReach, heavy: true }) });
    else {
      self.angle = ahead(d, self, t, time * 0.5);
      const at = { x: self.x + Math.cos(self.angle) * own.ahead, y: self.y + Math.sin(self.angle) * own.ahead };
      world.warn({ shape: 'circle', x: at.x, y: at.y, r: own.radius, windup: time, damage: d.damage, knock: 9, owner: self, land: (w) => {
        w.emit({ type: 'stomp', x: at.x, y: at.y, r: own.radius });
        w.emit({ type: 'shake', power: 3 });
      } });
    }
    self.play(d.length ? 'windup' : 'attack', 1, true);
    const long = wide ? time * 0.82 : time;
    yield* this.wait(long, (left) => {
      self.flush = 1 - left / long;
      if (!d.length) self.clipT = Math.min(self.clipT, WINDUP);
      else if (left < 0.12) self.play('attack');
    });
    self.flush = 0;
    yield* this.wait(d.recover);
    yield* this.wait(this.rng.range(...pair(own.every)) / haste, () => {
      const n = prey(self, world);
      if (n) turn(self, toward(self, n), 3);
      self.play('idle');
    });
  }
}

/** Puts its head down and runs in a straight line. A tree in the way hurts it more than anything the hero does. */
class ChargeBrain extends Scripted {
  private readonly hit = new Set<number>();
  private readonly feet = new Feet();
  protected override reset(self: Actor): void {
    self.ghost = false;
  }
  protected *life(self: Actor, world: World): Script {
    const C = json.charge;
    const { d } = this;
    const t = prey(self, world);
    if (!t || !world.notice(self, t)) {
      self.play('idle');
      yield;
      return;
    }
    self.mark = t;
    const far = t.gap(self.x, self.y);
    if (far > C.to || far < C.from || !world.map.clearPath(self, t)) {
      const at = toward(self, t);
      const to = far < C.from ? { x: self.x - Math.cos(at + 0.7) * 3, y: self.y - Math.sin(at + 0.7) * 3 } : t;
      // Too close for a run: a short toss of the head
      if (far < 0.7 && this.rng.chance(0.05)) {
        self.play('attack', 1, true);
        world.strike(t, { amount: d.damage * 0.5, x: self.x, y: self.y, knock: 5, by: self });
        yield* this.wait(0.5);
        return;
      }
      walk(self, world, to, d.speed);
      this.feet.steer(self);
      self.play('walk', d.speed / 3);
      yield;
      return;
    }
    self.angle = toward(self, t);
    world.warn({ shape: 'lane', x: self.x, y: self.y, angle: self.angle, length: C.length, width: C.width, windup: d.windup, damage: 0, unblockable: C.unblockable, owner: self, linger: 0.3 });
    const lane = world.warnings.at(-1)!;
    self.play('windup', 1, true);
    yield* this.wait(d.windup, (left) => {
      const n = prey(self, world);
      if (n && left > 0.24) turn(self, ahead(d, self, n, left + n.gap(self.x, self.y) / C.speed), 3.4);
      Object.assign(lane, { angle: self.angle, x: self.x, y: self.y });
      self.flush = 1 - left / d.windup;
    });
    self.flush = 0;
    self.ghost = true;
    this.hit.clear();
    const { angle } = self;
    let stopped = false;
    let [x, y] = [NaN, NaN];
    for (let left = C.length / C.speed; left > 0 && !stopped; left -= TICK) {
      self.play('run', 1.5);
      if (Math.hypot(self.x - x, self.y - y) < C.speed * TICK * 0.3) stopped = true;
      [x, y] = [self.x, self.y];
      self.wx = Math.cos(angle) * C.speed;
      self.wy = Math.sin(angle) * C.speed;
      for (const a of world.actors) {
        if (!fair(a) || this.hit.has(a.id) || self.gap(a.x, a.y) > a.r + 0.2) continue;
        this.hit.add(a.id);
        world.strike(a, { amount: d.damage, x: self.x, y: self.y, knock: 10, by: self, unblockable: C.unblockable });
      }
      yield;
    }
    self.ghost = false;
    if (stopped) {
      world.emit({ type: 'stomp', x: self.x, y: self.y, r: 1.2 });
      self.stunned = C.daze;
    }
    yield* this.wait(d.recover, () => self.play('idle'));
    yield* this.wait(d.cooldown * this.rng.range(0.7, 1.2), () => {
      const n = prey(self, world);
      if (n) turn(self, toward(self, n), 4);
      self.play('idle');
    });
  }
}

const CALLS = ['Get up, you dogs!', 'Together! All together!', 'A gold piece for the head!', 'Is that all? IS THAT ALL?'];
/** The one the others listen to. Two blows in a row, a step aside now and then, and a shout that puts everybody back on their feet. */
class CaptainBrain extends Scripted {
  private rally = this.rng.range(4, 8);
  private readonly feet = new Feet();
  striking = false;
  protected override reset(): void {
    this.striking = false;
  }
  guard(self: Actor, _from: number): number {
    return this.striking || self.stunned > 0 ? 1 : 0.85;
  }
  protected *life(self: Actor, world: World): Script {
    const C = json.captain;
    const { d } = this;
    const t = prey(self, world);
    if (!t || !world.notice(self, t)) {
      self.play('idle');
      yield;
      return;
    }
    self.mark = t;
    if ((this.rally -= TICK) < 0) {
      this.rally = this.rng.range(...pair(C.rallyEvery));
      const near = world.foes().filter((a) => a !== self && Math.hypot(a.x - self.x, a.y - self.y) < C.rallyReach);
      if (near.length) {
        self.say(this.rng.pick(CALLS), 2);
        self.play('attack', 0.6, true);
        world.emit({ type: 'roar', actor: self });
        for (const a of near) world.heal(a, a.maxHp * C.rallyHeal);
        yield* this.wait(0.9);
        return;
      }
    }
    const gap = t.gap(self.x, self.y) - self.r;
    if (gap > d.reach * 0.75) {
      walk(self, world, t, d.speed * hurry(d, gap));
      if (gap > 1.6) this.feet.steer(self);
      self.play('walk', d.speed / 3.2);
      yield;
      return;
    }
    if (this.rng.chance(C.dodge)) {
      const a = toward(self, t) + (this.rng.chance(0.5) ? 1.5 : -1.5);
      self.kx += Math.cos(a) * 9;
      self.ky += Math.sin(a) * 9;
      yield* this.wait(0.25, () => self.play('walk', 1.6));
    }
    for (let n = 0; n < C.combo; n++) {
      this.striking = true;
      const time = d.windup * (n ? 0.65 : 1);
      self.play('attack', 1, true);
      yield* this.wait(time, (left) => {
        const p = prey(self, world);
        if (p && left > 0.16) turn(self, toward(self, p), 5);
        self.clipT = Math.min(self.clipT, WINDUP);
        self.flush = 1 - left / time;
      });
      self.flush = 0;
      this.striking = false;
      self.clipT = STRIKE;
      self.kx += Math.cos(self.angle) * 4;
      self.ky += Math.sin(self.angle) * 4;
      world.emit({ type: 'swing', actor: self, angle: self.angle, dir: n % 2 ? -1 : 1, reach: d.reach, heavy: true });
      for (const a of world.actors) if (fair(a) && a.gap(self.x, self.y) - self.r <= d.reach && Math.cos(toward(self, a) - self.angle) > 0.35) world.strike(a, { amount: d.damage, x: self.x, y: self.y, knock: 5, by: self });
      yield* this.wait(0.2);
    }
    yield* this.wait(d.recover);
    yield* this.wait(d.cooldown * this.rng.range(0.7, 1.2), () => {
      const n = prey(self, world);
      if (n) turn(self, toward(self, n), 5);
      self.play('idle');
    });
  }
}

/** A soldier who has run away still knows how to hold a shield. He does not burn. */
class DeserterBrain extends LineBrain {
  protected override always(): void {
    // No fire in this one
  }
}

const make: Record<string, (d: EnemyData, rng: Rng) => Scripted> = {
  archer: (d, r) => new ArcherBrain(d, r), slam: (d, r) => new SlamBrain(d, r), charge: (d, r) => new ChargeBrain(d, r), captain: (d, r) => new CaptainBrain(d, r), line2: (d, r) => new DeserterBrain(d, r),
};
Object.assign(LEGION, make);
