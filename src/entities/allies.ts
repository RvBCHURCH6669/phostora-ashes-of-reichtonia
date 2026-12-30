import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { TAU } from '../core/space';
import type { World } from '../combat/world';
import type { Actor, Brain } from './actor';
import { toward, turn, walk } from './brains';

/** Notices when somebody pushes against a crate without getting anywhere, and sends them around it. */
class Feet {
  private x = NaN;
  private y = NaN;
  private stuck = 0;
  private side = 1;
  private left = 0;

  /** Call this after the way has been chosen. */
  steer(self: Actor): void {
    const v = Math.hypot(self.wx, self.wy);
    if (v > 0.8 && Math.hypot(self.x - this.x, self.y - this.y) < v * TICK * 0.45) this.stuck += TICK;
    else this.stuck = Math.max(0, this.stuck - TICK);
    this.x = self.x;
    this.y = self.y;
    if (this.stuck > 0.16) {
      this.stuck = 0;
      // The other way round, if this one did not help
      if (this.left > -0.6) this.side = -this.side;
      this.left = 0.55;
    }
    if ((this.left -= TICK) <= 0) return;
    const a = Math.atan2(self.wy, self.wx) + this.side * 1.35;
    self.wx = Math.cos(a) * v;
    self.wy = Math.sin(a) * v;
  }
}

/** Stands about: looks around, or shakes with fear. */
export class Bystander implements Brain {
  /** Set while the world is falling apart. */
  afraid = false;
  private look = 0;

  constructor(private readonly home: Point, private readonly face: number) {}

  think(self: Actor, world: World): void {
    this.look -= TICK;
    const near = this.afraid ? world.nearestFoe(self, 5) : null;
    if (near && near.gap(self.x, self.y) < 2.6) {
      // Backs away, as far as the wall allows
      const a = toward(self, near) + Math.PI;
      self.wx = Math.cos(a) * 2.6;
      self.wy = Math.sin(a) * 2.6;
      turn(self, a + Math.PI, 8);
      self.play('walk', -1);
      return;
    }
    if (Math.hypot(this.home.x - self.x, this.home.y - self.y) > (this.afraid ? 4 : 0.5)) {
      walk(self, world, this.home, 1.6);
      self.play('walk', 0.7);
      return;
    }
    const h = world.hero;
    const to = near ? toward(self, near) : Math.hypot(h.x - self.x, h.y - self.y) < 2.2 ? toward(self, h) : this.face + (this.look > 0 ? 0.5 : -0.3);
    if (this.look < -3) this.look = 2 + world.rng.range(0, 4);
    turn(self, to, 4);
    self.play('idle', this.afraid ? 2.4 : 0.8);
  }
}

/** Walks up and down a street without any hurry, and stops now and then to look at something. */
export class Stroller implements Brain {
  private way = 1;
  private rest = 0;
  private look = 0;
  private stuck = 0;
  private was: Point = { x: 0, y: 0 };
  private readonly feet = new Feet();
  constructor(private readonly path: readonly Point[], private at: number, private readonly speed: number, private readonly pause: readonly [number, number]) {}

  think(self: Actor, world: World): void {
    if (this.rest > 0) {
      this.rest -= TICK;
      turn(self, this.look, 3);
      self.play('idle', 0.9);
      return;
    }
    const to = this.path[this.at + (this.way > 0 ? 1 : 0)]!;
    const far = Math.hypot(to.x - self.x, to.y - self.y);
    if (far < 0.7) {
      const next = this.at + this.way;
      if (next < 0 || next > this.path.length - 2) this.way = -this.way;
      else this.at = next;
      if (world.rng.chance(0.45)) this.stop(self, world);
      return;
    }
    // Whoever stands in the way of somebody waits a moment, then turns round
    const slow = Math.hypot(self.x - this.was.x, self.y - this.was.y) < this.speed * TICK * 0.3;
    this.was = { x: self.x, y: self.y };
    this.stuck = slow ? this.stuck + TICK : Math.max(0, this.stuck - TICK * 2);
    if (this.stuck > 1.6) {
      this.stuck = 0;
      this.way = -this.way;
      return;
    }
    if (world.rng.chance(0.0006)) return this.stop(self, world);
    const a = toward(self, to) + Math.sin(world.time * 0.5 + self.id * 2) * 0.16;
    self.wx = Math.cos(a) * this.speed;
    self.wy = Math.sin(a) * this.speed;
    this.feet.steer(self);
    turn(self, a, 6);
    self.play('walk', this.speed / 2.3);
  }
  private stop(self: Actor, world: World): void {
    this.rest = world.rng.range(this.pause[0], this.pause[1]);
    this.look = self.angle + world.rng.range(-1.6, 1.6);
  }
}

/** Stands in a small circle with others. One speaks, the others listen. */
export class Chatter implements Brain {
  constructor(private readonly home: Point, private readonly face: number, private readonly turn: number, private readonly among: number) {}
  think(self: Actor, world: World): void {
    if (Math.hypot(this.home.x - self.x, this.home.y - self.y) > 0.4) {
      walk(self, world, this.home, 1.4);
      self.play('walk', 0.6);
      return;
    }
    turn(self, this.face, 5);
    const speaks = Math.floor((world.time + this.home.x * 3) / 3.4) % this.among === this.turn;
    self.play(speaks ? 'talk' : 'idle', 0.9);
  }
}

/** Runs along a row of places and is gone at the end. */
export class Runner implements Brain {
  private at = 0;
  private readonly feet = new Feet();
  constructor(
    private readonly way: readonly Point[],
    private readonly speed: number,
    private readonly lines: readonly string[] = [],
    private readonly done: (self: Actor) => void = (a) => void (a.gone = true),
    /** Stops after some seconds, kneels down and prays before running on. */
    private readonly prayer: { after: number; seconds: number; words: string } | null = null,
    private readonly step = 'walk',
  ) {}
  /** One of those who will stop to pray, or is praying now. */
  get prays(): boolean {
    return !!this.prayer && this.kneel >= 0;
  }
  private kneel = 0;
  private ran = 0;

  think(self: Actor, world: World): void {
    const to = this.way[this.at];
    if (!to) return;
    this.ran += TICK;
    if (this.prayer && this.kneel === 0 && this.ran > this.prayer.after) {
      this.kneel = this.prayer.seconds;
      self.say(this.prayer.words, this.prayer.seconds * 0.8);
    }
    if (this.kneel > 0) {
      this.kneel = Math.max(-1, this.kneel - TICK) || -1;
      self.play('pray');
      return;
    }
    const d = Math.hypot(to.x - self.x, to.y - self.y);
    if (d < 0.9 && ++this.at >= this.way.length) {
      this.done(self);
      return;
    }
    const a = toward(self, this.way[Math.min(this.at, this.way.length - 1)]!);
    // A little to and fro, so a crowd does not run on rails
    const sway = Math.sin(world.time * 1.3 + self.id * 2) * 0.22;
    self.wx = Math.cos(a + sway) * this.speed;
    self.wy = Math.sin(a + sway) * this.speed;
    this.feet.steer(self);
    turn(self, a, 10);
    self.play(this.step, this.step === 'limp' ? this.speed / 1.8 : this.speed / 3);
    if (this.lines.length && !self.bark && world.rng.chance(0.0016) && Math.hypot(world.hero.x - self.x, world.hero.y - self.y) < 9) self.say(world.rng.pick(this.lines), 2.2);
  }
}

export interface Fighter {
  damage: number;
  reach: number;
  every: number;
  speed: number;
  /** How wide the swing goes, as the cosine of half its angle: 0.35 is in front, -0.5 is nearly all around. */
  wide?: number;
  knock?: number;
  /** Shoots from this far away instead of walking up. */
  shoots?: number;
}

/** An arrow from somebody who is not the hero. */
function loose(self: Actor, world: World, damage: number): void {
  const a = self.angle + world.rng.range(-0.05, 0.05);
  const x = self.x + Math.cos(a) * 0.5;
  const y = self.y + Math.sin(a) * 0.5;
  const speed = 17;
  world.shots.push({ kind: 'arrow', element: 'blow', spell: null, x, y, px: x, py: y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, left: 0.75, damage, knock: 1.4, by: self, team: 'hero', blast: 0, big: false });
  world.emit({ type: 'shoot', x, y, angle: a, kind: 'arrow', element: 'blow' });
}

/** A soldier with a post. Fights whoever comes near, and goes back to it. */
export class Soldier implements Brain {
  private cooldown = 0;
  private windup = -1;
  private readonly side: number;
  protected readonly feet = new Feet();

  constructor(
    protected readonly f: Fighter,
    /** Where to stand, and how far to leave it. */
    public post: Point,
    public leash = 4,
    private readonly face = 0,
  ) {
    this.side = (post.x * 7.3 + post.y * 3.1) % TAU;
  }

  get striking(): boolean {
    return false;
  }

  interrupt(): void {
    this.windup = -1;
  }

  private seen: Actor | null = null;
  private look = 0;
  protected target(self: Actor, world: World): Actor | null {
    // In a great battle a soldier does not look around at every step
    if (world.hunters.length > 14 && --this.look > 0 && (!this.seen || (this.seen.alive && (!this.seen.high || !!this.f.shoots) && !this.seen.gone))) return this.seen;
    this.look = 7;
    return (this.seen = this.search(self, world));
  }
  private search(self: Actor, world: World): Actor | null {
    let best: Actor | null = null;
    let near = this.leash + 2;
    for (const a of world.hunters) {
      if (a.team !== 'demon' || !a.alive || a.ward || a.shy || (a.high && !this.f.shoots)) continue;
      const home = Math.hypot(a.x - this.post.x, a.y - this.post.y);
      const d = a.gap(self.x, self.y);
      if (home > this.leash + 1.4 || d > near || !world.map.clearPath(self, a)) continue;
      near = d;
      best = a;
    }
    return best;
  }

  think(self: Actor, world: World): void {
    this.cooldown -= TICK * (self.inspired > 0 ? 1.4 : 1);
    if (this.windup >= 0) {
      this.windup -= TICK;
      if (this.windup < 0) this.hit(self, world);
      return;
    }
    const t = this.target(self, world);
    if (t) {
      const gap = t.gap(self.x, self.y) - self.r;
      if (gap < this.f.reach * 0.7) {
        turn(self, toward(self, t), 12);
        if (this.cooldown > 0) {
          self.play(self.guards ? 'guard' : 'idle');
          return;
        }
        this.cooldown = this.f.every * world.rng.range(0.85, 1.2);
        this.windup = 0.1;
        self.play('attack', 1, true);
        return;
      }
      if (this.f.shoots && gap < this.f.shoots) {
        // Archers stay where they are, and aim
        turn(self, toward(self, t), 12);
        if (this.cooldown > 0) return self.play('idle');
        this.cooldown = this.f.every * world.rng.range(0.85, 1.25);
        self.play('attack', 1, true);
        loose(self, world, this.f.damage);
        return;
      }
      walk(self, world, t, this.f.speed);
      this.feet.steer(self);
      self.play('walk', this.f.speed / 3.4);
      return;
    }
    this.rest(self, world);
  }

  protected rest(self: Actor, world: World): void {
    const far = Math.hypot(this.post.x - self.x, this.post.y - self.y);
    if (far > 0.5) {
      walk(self, world, this.post, Math.min(this.f.speed, 1 + far * 2));
      this.feet.steer(self);
      self.play('walk', 1);
      return;
    }
    turn(self, this.face + Math.sin(world.time * 0.3 + this.side) * 0.25, 4);
    self.play(self.guards && world.calm < 3 ? 'guard' : 'idle');
  }

  private hit(self: Actor, world: World): void {
    const wide = this.f.wide ?? 0.35;
    world.emit({ type: 'swing', actor: self, angle: self.angle, dir: world.rng.chance(0.5) ? 1 : -1, reach: this.f.reach, heavy: wide < 0 });
    for (const a of world.foes()) {
      if (a.high || a.gap(self.x, self.y) - self.r > this.f.reach) continue;
      if (Math.cos(toward(self, a) - self.angle) < wide) continue;
      world.strike(a, { amount: this.f.damage, x: self.x, y: self.y, knock: this.f.knock ?? 2.4, by: self });
    }
  }
}

/** A companion: stays with the hero, fights by itself, and shouts demons away from others. */
export class Companion extends Soldier {
  private shout = 6;
  /** What the hero asked for. Without it, a companion does what makes sense. */
  told: { kind: 'attack'; target: Actor } | { kind: 'hold'; at: Point } | null = null;
  /** Laughs once in every fight, when it goes badly. */
  private laughed = false;
  constructor(f: Fighter, private readonly taunts: readonly string[] = [], private readonly own: { tauntEvery: number; laughAt?: number; laughHeal?: number } = { tauntEvery: 28 }) {
    super(f, { x: 0, y: 0 }, 7);
  }
  hurt(self: Actor, world: World): void {
    const { laughAt, laughHeal } = this.own;
    if (!laughAt || this.laughed || !self.alive || self.hp > self.maxHp * laughAt || self.hp <= 0) return;
    this.laughed = true;
    self.say(world.rng.pick(['HA! Is that all of it?', 'HAHA! Again! Do that again!']), 2.2);
    world.heal(self, self.maxHp * (laughHeal ?? 0));
  }
  get fighter(): Fighter {
    return this.f;
  }
  protected override target(self: Actor, world: World): Actor | null {
    const o = this.told;
    if (o?.kind === 'attack') {
      if (o.target.alive && !o.target.high && !o.target.gone) return o.target;
      if (!o.target.alive || o.target.gone) this.told = null;
    }
    return super.target(self, world);
  }

  override think(self: Actor, world: World): void {
    const h = world.hero;
    const hold = this.told?.kind === 'hold' ? this.told.at : null;
    this.post = hold ?? { x: h.x, y: h.y };
    if (!hold && Math.hypot(h.x - self.x, h.y - self.y) > 17) {
      const p = world.spotNear(h, 1.2, 2.4, 0.4);
      self.put(p.x, p.y);
    }
    if (world.calm > 5) this.laughed = false;
    if (world.calm > 2) self.hp = Math.min(self.maxHp, self.hp + self.maxHp * 0.06 * TICK);
    this.shout -= TICK * (self.inspired > 0 ? 2 : 1);
    if (this.shout <= 0 && this.taunts.length) {
      const near = world.foes().filter((a) => !a.boss && a.gap(self.x, self.y) < 7);
      if (near.length >= 2) {
        this.shout = this.own.tauntEvery;
        self.say(world.rng.pick(this.taunts), 1.8);
        world.emit({ type: 'roar', actor: self });
        for (const a of near) a.lured = { to: self, left: 5 };
      }
    }
    super.think(self, world);
  }

  protected override rest(self: Actor, world: World): void {
    if (this.told?.kind === 'hold') return super.rest(self, world);
    const h = world.hero;
    // At the hero's shoulder, a step behind
    const a = h.angle + Math.PI + 0.8;
    const home = { x: h.x + Math.cos(a) * 1.7, y: h.y + Math.sin(a) * 1.7 };
    const far = Math.hypot(home.x - self.x, home.y - self.y);
    if (far > 0.9) {
      walk(self, world, home, far > 4 ? this.f.speed * 1.25 : Math.min(this.f.speed, 1.2 + far * 1.5));
      this.feet.steer(self);
      self.play('walk', far > 4 ? 1.6 : 1.1);
    } else self.play('idle');
  }
}

/** A demon that has lost its pack. It hides in a side street, and only dares to jump on somebody who is alone. */
export class Stray implements Brain {
  readonly everyOther = true;
  private angry = 0;
  private mutter: number;

  constructor(
    private readonly inner: Brain,
    private readonly den: Point,
    /** True while the hero is out of the crowd and close enough. */
    private readonly alone: (world: World, self: Actor) => boolean,
    private readonly lines: readonly string[] = [],
  ) {
    this.mutter = 1 + ((den.x * 3.7 + den.y) % 4);
  }

  get striking(): boolean {
    return this.angry > 0 && (this.inner.striking ?? false);
  }
  hurt(self: Actor, world: World, amount: number): void {
    this.angry = 8;
    this.inner.hurt?.(self, world, amount);
  }
  interrupt(self: Actor, world: World): void {
    this.inner.interrupt?.(self, world);
  }

  think(self: Actor, world: World): void {
    this.angry -= TICK * 2;
    if (this.alone(world, self)) this.angry = Math.max(this.angry, 2.5);
    self.shy = this.angry <= 0;
    if (!self.shy) {
      self.alert = true;
      this.inner.think(self, world);
      return;
    }
    self.alert = false;
    const h = world.hero;
    const near = Math.hypot(h.x - self.x, h.y - self.y);
    if (Math.hypot(this.den.x - self.x, this.den.y - self.y) > 0.8) {
      walk(self, world, this.den, 3.4);
      self.play('walk', 1.2);
      return;
    }
    turn(self, toward(self, h), 5);
    self.play('idle', near < 10 ? 2.2 : 1);
    if (near < 10 && (this.mutter -= TICK * 2) < 0) {
      this.mutter = world.rng.range(6, 14);
      self.say(world.rng.pick(this.lines), 2);
    }
  }
}
