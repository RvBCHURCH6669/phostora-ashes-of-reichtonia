import { STRIKE, WINDUP } from '../art/skeleton';
import demons from '../../data/demons.json';
import type { EnemyData } from '../core/data';
import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { pair } from '../core/storyData';
import { turnTo } from '../core/space';
import type { Rng } from '../core/rng';
import type { World } from '../combat/world';
import { afflict } from '../combat/status';
import type { Actor, Brain } from './actor';
import { fair, Feet, hurry, LEGION, prey, toward, turn, walk } from './brains';

export type Script = Generator<void, void, void>;

/** A demon that follows a script: one thing after another, and it all starts over at the end. */
export abstract class Scripted implements Brain {
  private script: Script | null = null;
  constructor(protected readonly d: EnemyData, protected readonly rng: Rng) {}

  think(self: Actor, world: World): void {
    this.always(self, world);
    this.script ??= this.life(self, world);
    if (this.script.next().done) this.script = null;
  }
  interrupt(self: Actor, world: World): void {
    this.script = null;
    self.flush = 0;
    self.ghost = false;
    world.warnings = world.warnings.filter((w) => w.owner !== self);
    this.reset(self);
  }
  protected reset(_self: Actor): void {
    // Most of them have nothing to put away
  }
  protected always(_self: Actor, _world: World): void {
    // Runs with every thought, whatever else it does
  }
  protected abstract life(self: Actor, world: World): Script;

  protected *wait(seconds: number, each?: (left: number) => void): Script {
    for (let left = seconds; left > 0; left -= TICK) {
      each?.(left);
      yield;
    }
  }
}

/** Line infantry: walks at you behind a shield, strikes over it, and burns whoever stands too close. */
export class LineBrain extends Scripted {
  private heat = 0;
  private readonly feet = new Feet();
  striking = false;

  /** The shield stops much of what comes from the front. */
  guard(self: Actor, from: number): number {
    const D = demons.burning_legion;
    return Math.abs(turnTo(self.angle, from)) < (D.shieldArcDegrees * Math.PI) / 360 ? 1 - D.shield : 1;
  }
  protected override reset(): void {
    this.striking = false;
  }
  protected override always(self: Actor, world: World): void {
    const D = demons.burning_legion;
    if ((this.heat -= TICK) > 0) return;
    this.heat = D.auraEvery;
    for (const a of world.hunted) if (fair(a) && Math.hypot(a.x - self.x, a.y - self.y) - a.r < D.auraReach) world.strike(a, { amount: D.auraDamage, x: self.x, y: self.y, knock: 0, by: null, quiet: true, kind: 'fire' });
  }
  protected *life(self: Actor, world: World): Script {
    const { d } = this;
    const t = prey(self, world);
    if (!t || !world.notice(self, t)) {
      self.play('idle');
      yield;
      return;
    }
    self.mark = t;
    const gap = t.gap(self.x, self.y) - self.r;
    if (gap > d.reach * 0.75) {
      walk(self, world, t, d.speed * (gap > 5 ? hurry(d, gap) : d.rush ? 1 : demons.burning_legion.march));
      if (gap > 1.6) this.feet.steer(self);
      self.play('walk', d.speed / 3.4);
      yield;
      return;
    }
    const hero = t === world.hero;
    if (hero && world.striking >= world.level.attackers) {
      turn(self, toward(self, t), 6);
      self.play('idle');
      yield;
      return;
    }
    this.striking = true;
    self.play('attack', 1, true);
    yield* this.wait(d.windup, (left) => {
      if (left > 0.2) turn(self, toward(self, t), 4);
      self.clipT = Math.min(self.clipT, WINDUP);
      self.flush = 1 - left / d.windup;
    });
    self.flush = 0;
    this.striking = false;
    self.clipT = STRIKE;
    self.kx += Math.cos(self.angle) * 3;
    self.ky += Math.sin(self.angle) * 3;
    world.emit({ type: 'swing', actor: self, angle: self.angle, dir: 1, reach: d.reach, heavy: true });
    for (const a of world.actors) {
      if (!fair(a) || a.gap(self.x, self.y) - self.r > d.reach) continue;
      if (Math.cos(toward(self, a) - self.angle) > 0.45) world.strike(a, { amount: d.damage, x: self.x, y: self.y, knock: 5, by: self });
    }
    yield* this.wait(d.recover);
    yield* this.wait(d.cooldown * this.rng.range(0.7, 1.2), () => {
      const n = prey(self, world);
      if (n) turn(self, toward(self, n), 5);
      self.play('idle');
    });
  }
}

/** Circles above the fight, then drops on somebody. While it is up there only arrows and magic reach it. */
export class FiendBrain extends Scripted {
  private side: number;
  constructor(d: EnemyData, rng: Rng) {
    super(d, rng);
    this.side = rng.chance(0.5) ? 1 : -1;
  }
  protected override reset(self: Actor): void {
    self.z = 0;
    self.high = false;
    self.untouchable = false;
  }
  /** It likes archers and casters best. */
  private victim(self: Actor, world: World): Actor | null {
    let best: Actor | null = null;
    let score = Infinity;
    for (const a of world.actors) {
      if (!fair(a)) continue;
      const soft = a === world.hero && world.hero.weapon.kind !== 'melee' ? demons.winged_fiend.casterLove : 0;
      const d = Math.hypot(a.x - self.x, a.y - self.y) - soft - (a === world.hero ? 1.5 : 0);
      if (d < score) {
        score = d;
        best = a;
      }
    }
    return best;
  }
  protected *life(self: Actor, world: World): Script {
    const D = demons.winged_fiend;
    const { d } = this;
    self.high = true;
    // Up
    yield* this.wait(0.45, (left) => {
      self.z = D.height * (1 - left / 0.45);
      self.play('idle', 1.4);
    });
    self.z = D.height;
    let left = this.rng.range(...pair(D.diveEvery));
    let t = this.victim(self, world);
    while (left > 0 || !t || Math.hypot(t.x - self.x, t.y - self.y) > D.diveRange) {
      left -= TICK;
      t = this.victim(self, world);
      if (!t || !world.notice(self, t)) {
        self.play('idle');
        yield;
        continue;
      }
      self.mark = t;
      const at = toward(t, self) + this.side * 0.5;
      const go = { x: t.x + Math.cos(at) * D.circle, y: t.y + Math.sin(at) * D.circle };
      const a = Math.atan2(go.y - self.y, go.x - self.x);
      const v = Math.min(d.speed, Math.hypot(go.x - self.x, go.y - self.y) * 3);
      self.wx = Math.cos(a) * v;
      self.wy = Math.sin(a) * v;
      turn(self, toward(self, t), 6);
      self.play(v > 2 ? 'walk' : 'idle');
      yield;
    }
    // The circle shows where it will land
    const spot: Point = { x: t.x, y: t.y };
    world.warn({ shape: 'circle', x: spot.x, y: spot.y, r: D.radius, windup: D.windup, damage: d.damage, knock: 6, owner: self });
    const from = { x: self.x, y: self.y };
    self.play('windup', 1, true);
    const rise = D.windup * 0.55;
    yield* this.wait(rise, (n) => {
      turn(self, toward(self, spot), 9);
      self.z = D.height + 0.7 * (1 - n / rise);
    });
    self.untouchable = true;
    self.ghost = true;
    const fall = D.windup - rise;
    const top = self.z;
    yield* this.wait(fall, (n) => {
      const k = 1 - n / fall;
      self.play('dive');
      self.x = from.x + (spot.x - from.x) * k;
      self.y = from.y + (spot.y - from.y) * k;
      self.z = top * (1 - k * k);
    });
    self.untouchable = self.ghost = self.high = false;
    self.z = 0;
    self.x = spot.x;
    self.y = spot.y;
    world.emit({ type: 'stomp', x: spot.x, y: spot.y, r: D.radius * 0.8 });
    // Now it stands on the ground, and anybody can get at it
    let claw = 0.3;
    self.play('attack', 1, true);
    yield* this.wait(D.ground, () => {
      const n = prey(self, world);
      if (!n) return;
      turn(self, toward(self, n), 7);
      if ((claw -= TICK) > 0) return;
      claw = D.clawEvery;
      if (n.gap(self.x, self.y) - self.r < d.reach) {
        self.play('attack', 1, true);
        world.strike(n, { amount: d.damage * 0.6, x: self.x, y: self.y, knock: 2, by: self });
        world.emit({ type: 'swing', actor: self, angle: self.angle, dir: 1, reach: d.reach, heavy: false });
      }
    });
    this.side = -this.side;
  }
}

/** Stays behind the others, throws hellfire at the ground under your feet, and knows what you are afraid of. */
export class HexerBrain extends Scripted {
  private fire: number;
  private dread: number;
  constructor(d: EnemyData, rng: Rng) {
    super(d, rng);
    this.fire = rng.range(0.8, 2.2);
    this.dread = rng.range(5, 11);
  }
  protected *life(self: Actor, world: World): Script {
    const D = demons.infernal_hexer;
    const { d } = this;
    const t = prey(self, world);
    if (!t || !world.notice(self, t)) {
      self.play('idle');
      yield;
      return;
    }
    self.mark = t;
    const far = Math.hypot(t.x - self.x, t.y - self.y);
    this.fire -= TICK;
    this.dread -= TICK;
    if (this.dread <= 0 && far < D.dreadReach + 1.5) {
      // A cold ring that anybody can walk out of
      this.dread = this.rng.range(...pair(D.dreadEvery));
      world.warn({ shape: 'circle', x: self.x, y: self.y, r: D.dreadReach, windup: D.dreadWindup, damage: 0, element: 'shadow', owner: self, land: (w) => {
        w.emit({ type: 'spell', x: self.x, y: self.y, r: D.dreadReach, element: 'shadow', big: true });
        for (const a of w.actors) if (fair(a) && Math.hypot(a.x - self.x, a.y - self.y) < D.dreadReach) afflict(w, a, 'feared', D.dreadSeconds, 0, self);
      } });
      self.say('Look at me.', 1.4);
      yield* this.wait(D.dreadWindup, () => self.play('cast', 0.6));
      yield* this.wait(d.recover, () => self.play('idle'));
      return;
    }
    if (this.fire <= 0 && far < D.fireRange && world.map.clearPath(self, t)) {
      this.fire = this.rng.range(...pair(D.fireEvery));
      const spot = { x: t.x + this.rng.range(-0.4, 0.4), y: t.y + this.rng.range(-0.4, 0.4) };
      self.angle = toward(self, t);
      self.play('cast', 0.5, true);
      world.warn({ shape: 'circle', x: spot.x, y: spot.y, r: D.fireRadius, windup: D.fireWindup, damage: d.damage, knock: 4, element: 'fire', owner: self, land: (w) => {
        w.emit({ type: 'blast', x: spot.x, y: spot.y, r: D.fireRadius, big: false });
        w.hazards.push({ kind: 'patch', x: spot.x, y: spot.y, r: D.fireRadius * 0.6, left: D.patch, damage: 3, next: 0.4, seed: spot.x * 5 + spot.y });
      } });
      yield* this.wait(D.fireWindup * 0.8);
      yield* this.wait(d.recover, () => self.play('idle'));
      return;
    }
    // Neither too close nor too far
    const at = toward(t, self);
    const wish = far < D.near ? D.keep : far > D.keep + 1.5 ? D.keep : far;
    walk(self, world, { x: t.x + Math.cos(at + 0.12) * wish, y: t.y + Math.sin(at + 0.12) * wish }, d.speed, false);
    turn(self, toward(self, t), 6);
    self.play(Math.hypot(self.wx, self.wy) > 0.4 ? 'walk' : 'idle', 0.8);
    yield;
  }
}

/** A giant. Everything it does can be seen coming, and nothing it does can be stopped. */
export class BruteBrain extends Scripted {
  private readonly hit = new Set<number>();
  /** The story can send it somewhere first, such as through a gate. */
  goal: Point | null = null;

  override interrupt(): void {
    // It does not notice
  }
  protected *life(self: Actor, world: World): Script {
    const D = demons.pit_brute;
    const { d } = this;
    const t = prey(self, world);
    if (!t || !world.notice(self, t)) {
      self.play('idle');
      yield;
      return;
    }
    self.mark = t;
    const far = Math.hypot(t.x - self.x, t.y - self.y);
    if (far > 4.5 && far < D.chargeLength && this.rng.chance(0.012) && world.map.clearPath(self, t)) {
      yield* this.charge(self, world, toward(self, t));
      return;
    }
    if (far - t.r > D.slamAhead + D.slamRadius * 0.55) {
      walk(self, world, t, d.speed);
      self.play('walk', 0.9);
      yield;
      return;
    }
    self.angle = toward(self, t);
    const at = { x: self.x + Math.cos(self.angle) * D.slamAhead, y: self.y + Math.sin(self.angle) * D.slamAhead };
    world.warn({ shape: 'circle', x: at.x, y: at.y, r: D.slamRadius, windup: D.slamWindup, damage: d.damage, knock: 11, owner: self, land: (w) => {
      w.emit({ type: 'stomp', x: at.x, y: at.y, r: D.slamRadius });
      w.emit({ type: 'shake', power: 5 });
    } });
    self.play('windup', 1, true);
    yield* this.wait(D.slamWindup, (left) => {
      self.flush = (1 - left / D.slamWindup) * 0.6;
      if (left < 0.12) self.play('attack');
    });
    self.flush = 0;
    yield* this.wait(d.recover);
    yield* this.wait(this.rng.range(...pair(D.every)), () => {
      const n = prey(self, world);
      if (n) turn(self, toward(self, n), 1.6);
      self.play('idle');
    });
  }

  /** Lowers its head and runs. */
  *charge(self: Actor, world: World, angle: number): Script {
    const D = demons.pit_brute;
    self.angle = angle;
    world.warn({ shape: 'lane', x: self.x, y: self.y, angle, length: D.chargeLength, width: D.chargeWidth, windup: D.chargeWindup, damage: 0, unblockable: D.unblockable, owner: self, linger: 0.3 });
    self.play('windup', 1, true);
    world.emit({ type: 'roar', actor: self });
    yield* this.wait(D.chargeWindup, (left) => (self.flush = (1 - left / D.chargeWindup) * 0.7));
    self.flush = 0;
    self.ghost = true;
    this.hit.clear();
    let shake = 0;
    yield* this.wait(D.chargeLength / D.chargeSpeed, () => {
      self.play('run', 1.4);
      self.wx = Math.cos(angle) * D.chargeSpeed;
      self.wy = Math.sin(angle) * D.chargeSpeed;
      if ((shake -= TICK) < 0) {
        shake = 0.16;
        world.emit({ type: 'shake', power: 2.5 });
      }
      for (const a of world.actors) {
        if (!fair(a) || this.hit.has(a.id) || a.gap(self.x, self.y) > self.r + 0.25) continue;
        this.hit.add(a.id);
        world.strike(a, { amount: this.d.damage * D.chargeDamage, x: self.x, y: self.y, knock: 12, by: self, unblockable: D.unblockable });
      }
    });
    self.ghost = false;
    world.emit({ type: 'stomp', x: self.x, y: self.y, r: 2 });
    yield* this.wait(this.d.recover, () => self.play('idle'));
  }
}

/** Runs down the road with all the others and bursts out of the gate, before it looks for somebody to kill. */
export class Rush implements Brain {
  readonly everyOther = true;
  private at = 0;
  private patience = 9;
  constructor(
    private readonly inner: Brain,
    private readonly way: readonly Point[],
    private readonly speed: number,
  ) {}
  get striking(): boolean {
    return false;
  }
  private done(self: Actor): void {
    self.ghost = false;
    self.brain = this.inner;
  }
  hurt(self: Actor, world: World, amount: number): void {
    // Only a bad wound makes it turn on whoever gave it one
    if (this.at > 0 && self.hp < self.maxHp * 0.6) this.done(self);
    this.inner.hurt?.(self, world, amount);
  }
  interrupt(self: Actor): void {
    this.done(self);
  }
  think(self: Actor): void {
    const to = this.way[this.at];
    if (!to || (this.patience -= TICK * 2) < 0) return this.done(self);
    // In the crush they climb over each other, and over whoever stands in the way
    self.ghost = true;
    if (Math.hypot(to.x - self.x, to.y - self.y) < 0.8) {
      this.at++;
      return;
    }
    self.angle = toward(self, to);
    const a = self.angle + Math.sin(self.id * 1.7 + this.patience * 3) * 0.18;
    self.wx = Math.cos(a) * this.speed;
    self.wy = Math.sin(a) * this.speed;
    self.play(self.data?.brain === 'hound' ? 'run' : 'walk', this.speed / 3);
  }
}

Object.assign(LEGION, {
  line: (d: EnemyData, rng: Rng) => new LineBrain(d, rng),
  fiend: (d: EnemyData, rng: Rng) => new FiendBrain(d, rng),
  hexer: (d: EnemyData, rng: Rng) => new HexerBrain(d, rng),
  brute: (d: EnemyData, rng: Rng) => new BruteBrain(d, rng),
});
