import { STRIKE, WINDUP } from '../art/skeleton';
import outlaws from '../../data/outlaws.json';
import { bosses, type BossAttack, type BossPhase, type EnemyData } from '../core/data';
import { TICK } from '../core/loop';
import type { Rng } from '../core/rng';
import type { Point } from '../core/settings';
import { t as text } from '../core/strings';
import { clamp, TAU, turnTo } from '../core/space';
import type { Warning } from '../combat/hazards';
import { afflict } from '../combat/status';
import type { World } from '../combat/world';
import type { Actor, Brain } from './actor';
import { TITANS } from './titans';

const RAD = Math.PI / 180;

/** The ranks of the Burning Legion add themselves here, so the two files do not need each other to start. */
export const LEGION: Record<string, (d: EnemyData, rng: Rng) => Brain> = {};

/** Somebody a demon may hurt. */
export const fair = (a: Actor): boolean => a.alive && (a.team === 'hero' || a.hunted) && !a.hidden && !a.aloft && !a.riding;

export function makeBrain(d: EnemyData, rng: Rng): Brain {
  if (d.brain === 'boss') return new BossBrain(d);
  const make = LEGION[d.brain];
  if (make) return make(d, rng);
  return d.brain === 'hound' ? new HoundBrain(d, rng) : new SwarmBrain(d, rng);
}

/** The closest living friend of the hero, with the hero counting as a little closer than they are. */
export function prey(self: Actor, world: World): Actor | null {
  const l = self.lured;
  if (l && l.to.alive && !l.to.hidden) return l.to;
  let best: Actor | null = null;
  let score = Infinity;
  // In a crowd the last choice is good for a moment
  const crowd = world.hunted.length > 12;
  if (crowd && self.mark && fair(self.mark) && (world.ticks + self.id * 5) % 16 > 1) return self.mark;
  for (const a of world.hunted) {
    if (!fair(a)) continue;
    // Whoever thinks a little goes for the hunter, and not for the dog
    const d = Math.hypot(a.x - self.x, a.y - self.y) - (a === world.hero ? 1.5 : 0) + (a === world.pet && self.data?.lead ? outlaws.dog : 0);
    if (d < score) {
      score = d;
      best = a;
    }
  }
  return best;
}

/** Walks toward a place, going round walls when it cannot be seen. */
export function walk(self: Actor, world: World, to: Point, speed: number, face = true): void {
  let a = Math.atan2(to.y - self.y, to.x - self.x);
  const d = Math.hypot(to.x - self.x, to.y - self.y);
  if (d < 0.12) return;
  if (d > 1.5 && !world.map.wayClear(self, to)) a = world.flow.way(self) ?? a;
  // Lean away from neighbours, so a pack spreads out instead of queueing.
  let sx = Math.cos(a);
  let sy = Math.sin(a);
  const lean = (b: Actor): void => {
    if (b.team !== self.team || !b.alive) return;
    const dx = self.x - b.x;
    const dy = self.y - b.y;
    const far = Math.hypot(dx, dy);
    const gap = far - self.r - b.r;
    if (gap > 0.7) return;
    const k = ((0.7 - gap) * 0.9) / (far || 1);
    sx += dx * k;
    sy += dy * k;
  };
  const row = world.row;
  for (let i = self.order - 1; i >= 0 && self.x - row[i]!.x < 1.9; i--) lean(row[i]!);
  for (let i = self.order + 1; i < row.length && row[i]!.x - self.x < 1.9; i++) lean(row[i]!);
  const n = Math.hypot(sx, sy) || 1;
  const v = Math.min(speed, d * 6);
  self.wx = (sx / n) * v;
  self.wy = (sy / n) * v;
  if (face) turn(self, Math.atan2(sy, sx), 9);
}

export function turn(self: Actor, to: number, rate: number): void {
  const d = turnTo(self.angle, to);
  self.angle += clamp(d, -rate * TICK, rate * TICK);
}
export const toward = (self: Actor, t: Point): number => Math.atan2(t.y - self.y, t.x - self.x);
/** Where to aim so that the blow and the prey arrive at the same place in so many seconds. */
export const ahead = (d: EnemyData, self: Actor, t: Actor, seconds: number): number => {
  const k = (d.lead ?? 0) * seconds;
  return Math.atan2(t.y + t.wy * k - self.y, t.x + t.wx * k - self.x);
};
/** Nobody can walk away from a wolf: far from its prey it runs. */
export const hurry = (d: EnemyData, gap: number): number => (gap > 4 ? (d.rush ?? 1) : 1);

/** Notices when somebody pushes against a crate without getting anywhere, and sends them around it. */
export class Feet {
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

type SwarmState = 'roam' | 'close' | 'windup' | 'leap' | 'recover' | 'flinch';

/** Imps and Hell Thralls: surround, take turns, and strike with a short wind-up you can see. */
class SwarmBrain implements Brain {
  readonly everyOther = true;
  private state: SwarmState = 'roam';
  private timer = 0;
  private cooldown: number;
  private slot: number;
  private readonly wait: number;
  private readonly feet = new Feet();

  constructor(
    private readonly d: EnemyData,
    rng: Rng,
  ) {
    this.slot = rng.range(0, TAU);
    this.cooldown = rng.range(0.2, 1.2);
    this.wait = rng.range(2.1, 3.3);
  }

  get striking(): boolean {
    return this.state === 'windup';
  }

  hurt(self: Actor, _world: World, amount: number): void {
    // Once it has crouched for a pounce, only a really hard blow stops it
    if (this.state === 'leap' || (this.state === 'windup' && amount < self.maxHp * (this.d.leap ? 0.7 : 0.3))) return;
    this.state = 'flinch';
    this.timer = 0.22;
    self.play('hurt', 1, true);
  }

  interrupt(): void {
    this.state = 'close';
    this.timer = 0;
    this.cooldown = Math.max(this.cooldown, 0.4);
  }

  think(self: Actor, world: World): void {
    this.cooldown -= TICK * 2;
    this.timer -= TICK * 2;
    const t = prey(self, world);
    if (!t || !world.notice(self, t)) {
      self.play('idle');
      return;
    }
    self.mark = t;
    const d = this.d;
    const gap = t.gap(self.x, self.y) - self.r;
    // Only a few may strike at the hero at once. Soldiers and companions have to look after themselves.
    const hero = t === world.hero;
    switch (this.state) {
      case 'flinch':
        if (this.timer <= 0) this.state = 'close';
        return;
      case 'recover':
        // Skirmishers hop back out of reach. The rest just stand there breathing.
        if (d.courage === 'skirmish') {
          const a = toward(self, t) + Math.PI + Math.sin(self.id) * 0.8;
          self.wx = Math.cos(a) * d.speed * 0.9;
          self.wy = Math.sin(a) * d.speed * 0.9;
          self.play('walk', -1);
        }
        if (this.timer <= 0) this.state = 'close';
        return;
      case 'windup': {
        turn(self, toward(self, t), 6);
        self.clipT = Math.min(self.clipT, WINDUP);
        if (d.leap) self.flush = Math.max(0, 1 - this.timer / d.windup) * 0.8;
        if (this.timer > 0) return;
        self.flush = 0;
        if (d.leap && gap > d.reach * 0.6) {
          // Off it goes, to where the prey stands now. Step aside and it lands in the dirt.
          const far = Math.min(d.leap + 0.4, gap + 0.35);
          self.angle = ahead(d, self, t, 0.2);
          self.kx = Math.cos(self.angle) * far * 9;
          self.ky = Math.sin(self.angle) * far * 9;
          self.clipT = STRIKE;
          this.state = 'leap';
          this.timer = 0.24;
          return;
        }
        // The blow: a short lunge that hits only what is still in front.
        self.clipT = STRIKE;
        self.kx += Math.cos(self.angle) * 3.4;
        self.ky += Math.sin(self.angle) * 3.4;
        const now = t.gap(self.x, self.y) - self.r;
        const facing = Math.abs(turnTo(self.angle, toward(self, t))) < 1;
        if (now < d.reach && facing) world.strike(t, { amount: d.damage, x: self.x, y: self.y, knock: 2.5, by: self });
        world.emit({ type: 'swing', actor: self, angle: self.angle, dir: 1, reach: d.reach, heavy: false });
        this.state = 'recover';
        this.timer = d.recover;
        this.cooldown = d.cooldown * world.rng.range(0.85, 1.25);
        return;
      }
      case 'leap': {
        const hit = gap < d.reach * 0.7;
        if (hit) {
          world.strike(t, { amount: d.damage, x: self.x, y: self.y, knock: 2.5, by: self });
          world.emit({ type: 'swing', actor: self, angle: self.angle, dir: 1, reach: d.reach, heavy: false });
        }
        if (!hit && this.timer > 0) return;
        this.state = 'recover';
        // A pounce that misses leaves it lying there for a moment
        this.timer = d.recover * (hit ? 1 : 1.8);
        this.cooldown = d.cooldown * world.rng.range(0.85, 1.25);
        return;
      }
      default: {
        const turnToHit = this.cooldown <= 0 && (!hero || world.striking < world.level.attackers);
        if (turnToHit && gap < (d.leap && world.map.clearPath(self, t) ? d.leap : d.reach * 0.72)) {
          this.state = 'windup';
          if (hero) world.striking++;
          this.timer = d.windup;
          self.play('attack', 1, true);
          return;
        }
        this.slot += Math.sin(world.time * 0.4 + self.id) * 0.012;
        const ring = turnToHit ? t.r + self.r + d.reach * 0.35 : this.wait;
        const goal = turnToHit && gap < 2.4 ? { x: t.x, y: t.y } : { x: t.x + Math.cos(this.slot) * ring, y: t.y + Math.sin(this.slot) * ring };
        const far = gap > 4 ? 1 : turnToHit ? 0.95 : 0.55;
        walk(self, world, goal, d.speed * far * hurry(d, gap), gap > 2.6);
        if (gap > 2) this.feet.steer(self);
        if (gap <= 2.6) turn(self, toward(self, t), 14);
        const v = Math.hypot(self.wx, self.wy);
        if (v > 0.3) self.play('walk', Math.max(0.5, v / 3));
        else self.play('idle');
      }
    }
  }
}

/** Hellhounds circle, crouch behind a red lane, then come straight down it. */
class HoundBrain implements Brain {
  private state: 'circle' | 'crouch' | 'dash' | 'recover' = 'circle';
  private timer = 0;
  private cooldown: number;
  private side: number;
  private lane: Warning | null = null;
  private readonly hit = new Set<number>();

  constructor(
    private readonly d: EnemyData,
    rng: Rng,
  ) {
    this.cooldown = rng.range(1, 2.6);
    this.side = rng.chance(0.5) ? 1 : -1;
  }

  interrupt(self: Actor, world: World): void {
    if (this.state === 'crouch') world.warnings = world.warnings.filter((w) => w !== this.lane);
    this.lane = null;
    self.ghost = false;
    self.flush = 0;
    this.state = 'recover';
    this.timer = 0.3;
  }

  think(self: Actor, world: World): void {
    const d = this.d;
    this.timer -= TICK;
    this.cooldown -= TICK;
    const t = prey(self, world);
    if (!t || !world.notice(self, t)) {
      self.play('idle');
      return;
    }
    const gap = t.gap(self.x, self.y) - self.r;
    const at = toward(self, t);
    if (this.state === 'crouch') {
      if (this.timer > (d.lead ? 0.2 : 0.28)) turn(self, d.lead ? ahead(d, self, t, this.timer + gap / 15) : at, d.lead ? 4 : 2.2);
      self.play('windup');
      self.flush = 1 - this.timer / d.windup;
      if (this.lane) Object.assign(this.lane, { angle: self.angle, x: self.x, y: self.y });
      if (this.timer > 0) return;
      this.state = 'dash';
      this.timer = 0.52;
      this.hit.clear();
      self.flush = 0;
      self.ghost = true;
      return;
    }
    if (this.state === 'dash') {
      self.play('run', 1.4);
      self.wx = Math.cos(self.angle) * 15;
      self.wy = Math.sin(self.angle) * 15;
      for (const a of world.actors) {
        if (fair(a) && !this.hit.has(a.id) && self.gap(a.x, a.y) < a.r + 0.15) {
          this.hit.add(a.id);
          world.strike(a, { amount: d.damage, x: self.x, y: self.y, knock: 8, by: self });
        }
      }
      if (this.timer <= 0) {
        self.ghost = false;
        this.state = 'recover';
        this.timer = d.recover;
      }
      return;
    }
    if (this.state === 'recover') {
      self.play('idle');
      if (this.timer <= 0) {
        this.state = 'circle';
        this.cooldown = d.cooldown * world.rng.range(0.8, 1.3);
        this.side = -this.side;
      }
      return;
    }
    const dist = Math.hypot(t.x - self.x, t.y - self.y);
    if (this.cooldown <= 0 && dist < 8 && dist > 1.6 && world.map.clearPath(self, t)) {
      this.state = 'crouch';
      this.timer = d.windup;
      self.angle = at;
      // The lane follows the hound's nose until it commits.
      this.lane = world.warn({ shape: 'lane', x: self.x, y: self.y, angle: at, length: 7.6, width: 1.25, windup: d.windup, damage: 0, owner: self, linger: 0.3 });
      return;
    }
    if (this.cooldown <= 0.8 && gap < 0.8) {
      // Too close to charge: snap and spring away.
      world.strike(t, { amount: d.damage * 0.5, x: self.x, y: self.y, knock: 2, by: self });
      self.play('attack', 1, true);
      this.state = 'recover';
      this.timer = 0.5;
      return;
    }
    const away = at + Math.PI + this.side * 0.5;
    walk(self, world, { x: t.x + Math.cos(away) * 5.2, y: t.y + Math.sin(away) * 5.2 }, d.speed * hurry(d, gap - 3));
    self.play(Math.hypot(self.wx, self.wy) > 0.5 ? 'walk' : 'idle', 1.2);
  }

}

type Script = Generator<void, void, void>;

/** Bosses run through the attack list in data/bosses.json. Every attack warns first. */
class BossBrain implements Brain {
  private script: Script | null = null;
  private next = 0;
  private phase = 0;

  constructor(private readonly d: EnemyData) {}

  think(self: Actor, world: World): void {
    self.alert = true;
    const wings = bosses[this.d.id]?.flies;
    if (wings) self.armour = self.high ? wings.armour : this.d.armour;
    this.script ??= this.life(self, world);
    if (this.script.next().done) this.script = null;
  }

  private *wait(seconds: number, each?: (left: number) => void): Script {
    for (let t = seconds; t > 0; t -= TICK) {
      each?.(t);
      yield;
    }
  }

  private *life(self: Actor, world: World): Script {
    const data = bosses[this.d.id];
    if (!data) throw new Error(`data/bosses.json has nothing for "${this.d.id}".`);
    self.play('cast');
    world.emit({ type: 'roar', actor: self });
    yield* this.wait(data.roar, () => world.rng.chance(0.2) && world.emit({ type: 'shake', power: 1.6 }));
    for (;;) {
      const t = prey(self, world);
      if (!t) {
        self.play('idle');
        yield;
        continue;
      }
      const share = self.hp / self.maxHp;
      const phase = data.phases.reduce((best, p, i) => (share <= p.below ? i : best), 0);
      const p = data.phases[phase]!;
      if (phase !== this.phase) {
        this.phase = phase;
        this.next = 0;
        self.phase = phase;
        self.high = false;
        if (p.figure) self.figure = p.figure;
        if (p.says) self.say(this.line(p.says, world), 3);
        if (p.guard) yield* this.hide(p.guard, self, world, t);
        world.fury = !!p.fury && !p.cold;
        world.veil = p.veil ?? 0;
        if (p.fury) {
          self.say(this.line('fury', world), 2.6);
          world.emit({ type: 'words', text: text('fight.fury'), x: self.x, y: self.y, tone: 'gold' });
          // Her howl goes through bone. The wise and the lantern-lit shake it off sooner.
          for (const f of world.friends()) if (Math.hypot(f.x - self.x, f.y - self.y) < 9) afflict(world, f, 'feared', 1.3, 0, self);
        }
        self.play('cast', 1, true);
        world.emit({ type: 'roar', actor: self });
        yield* this.wait(1.1);
      }
      // Stalk toward the hero between attacks.
      yield* this.wait(p.pause, () => {
        if (t.hidden) {
          self.play('idle');
          return;
        }
        if (data.flies) return this.circle(self, world, t, data.flies, p.speed);
        const gap = t.gap(self.x, self.y) - self.r;
        turn(self, toward(self, t), 2.6);
        if (gap > 2.2) {
          walk(self, world, t, this.d.speed * p.speed, false);
          self.play('walk', p.speed);
        } else self.play('idle');
      });
      if (t.hidden || !t.alive) continue;
      let name = p.attacks[this.next++ % p.attacks.length]!;
      const gap = t.gap(self.x, self.y) - self.r;
      // A bite needs someone to bite.
      if (name === 'bite' && gap > 3) name = 'charge';
      const a = data.attacks[name]!;
      yield* this.attack(name, a, self, world, t, p.speed);
      self.flush = 0;
    }
  }

  /** Around its prey in the air. Every now and then it changes its mind about the direction. */
  private round = 1;
  private circle(self: Actor, world: World, t: Actor, f: { radius: number; speed: number; height: number }, speed: number): void {
    self.high = true;
    self.z += (f.height - self.z) * 0.06;
    if (world.rng.chance(0.004)) this.round = -this.round;
    const a = Math.atan2(self.y - t.y, self.x - t.x) + this.round * 0.45;
    const to = { x: t.x + Math.cos(a) * f.radius, y: t.y + Math.sin(a) * f.radius };
    const d = Math.hypot(to.x - self.x, to.y - self.y) || 1;
    self.wx = ((to.x - self.x) / d) * f.speed * speed;
    self.wy = ((to.y - self.y) / d) * f.speed * speed;
    self.angle = toward(self, t);
    self.play('walk', speed);
  }

  private line(when: string, world: World): string | undefined {
    const list = bosses[this.d.id]?.lines[when];
    return list && world.rng.pick(list);
  }

  /** Calls helpers and cannot be hurt until they are dead. It still fights, but from further back. */
  private *hide(g: NonNullable<BossPhase['guard']>, self: Actor, world: World, t: Actor): Script {
    const data = bosses[this.d.id]!;
    self.play('cast', 1, true);
    self.say(this.line('guard', world), 2.6);
    world.emit({ type: 'roar', actor: self });
    const pack: Actor[] = [];
    for (const s of g.summon) {
      for (let i = 0; i < s.count; i++) {
        const p = world.spotNear(self, 3.5, 7, 0.5);
        world.emit({ type: 'burst', x: p.x, y: p.y, r: 1 });
        const a = world.spawn(s.id, p.x, p.y);
        a.alert = true;
        pack.push(a);
      }
    }
    const left = (): number => pack.filter((a) => a.alive).length;
    self.ward = { goal: g.goal, left: left() };
    let next = 0;
    while (left() > 0) {
      yield* this.wait(g.pause, () => {
        self.ward!.left = left();
        turn(self, toward(self, t), 2.6);
        self.play('idle');
      });
      if (left() === 0) break;
      const name = g.attacks[next++ % g.attacks.length]!;
      yield* this.attack(name, data.attacks[name]!, self, world, t, 1);
      self.flush = 0;
    }
    self.ward = null;
    self.say(this.line('guardBroken', world), 2.4);
    yield* this.stun(self, world, 1.6);
  }

  private *stun(self: Actor, world: World, seconds: number): Script {
    self.stunned = seconds;
    world.emit({ type: 'words', text: text('fight.stunned'), x: self.x, y: self.y, tone: 'gold' });
    self.play('hurt');
    yield* this.wait(seconds);
  }

  private *attack(name: string, a: BossAttack, self: Actor, world: World, t: Actor, haste: number): Script {
    const n = (key: string, plain = NaN): number => Number(a[key] ?? plain);
    const windup = a.warning / haste;
    const unblockable = a.unblockable === true;
    const flush = (left: number): void => void (self.flush = 1 - left / windup);
    const kind = String(a.kind ?? name);
    const own = TITANS[kind];
    if (own) return yield* own({ name, a, self, world, t, haste, windup, unblockable, n, flush, wait: (s, each) => this.wait(s, each), say: (when) => this.line(when, world) });
    switch (kind) {
      case 'bite': {
        self.angle = toward(self, t);
        self.play('windup');
        world.warn({ shape: 'cone', x: self.x, y: self.y, angle: self.angle, length: n('reach'), spread: n('spreadDegrees') * RAD, windup, damage: n('damage'), knock: n('knock'), owner: self, unblockable, linger: 0.12 });
        yield* this.wait(windup, flush);
        self.play('attack', 1, true);
        self.clipT = 0.1;
        self.kx += Math.cos(self.angle) * 60;
        self.ky += Math.sin(self.angle) * 60;
        world.emit({ type: 'shake', power: 2.5 });
        yield* this.wait(0.45);
        return;
      }
      case 'sweep': {
        // One blow with something as long as a cart, straight ahead
        self.angle = toward(self, t);
        self.play('windup');
        world.warn({ shape: 'lane', x: self.x, y: self.y, angle: self.angle, length: n('length'), width: n('width'), windup, damage: n('damage'), knock: n('knock'), owner: self, unblockable, linger: 0.15 });
        yield* this.wait(windup, flush);
        self.flush = 0;
        self.play('attack', 1, true);
        world.emit({ type: 'shake', power: 5 });
        for (let k = 2; k < n('length'); k += 2.2) world.emit({ type: 'stomp', x: self.x + Math.cos(self.angle) * k, y: self.y + Math.sin(self.angle) * k, r: 1.6 });
        yield* this.wait(0.7);
        return;
      }
      case 'summon': {
        self.play('cast');
        world.emit({ type: 'roar', actor: self });
        yield* this.wait(windup, flush);
        self.flush = 0;
        for (const id of ['hell_thrall', 'infernal_hexer']) for (let i = 0; i < n(id); i++) {
          if (world.hunters.length > n('most')) break;
          const p = world.spotNear(self, 2.5, 6, 0.5);
          world.emit({ type: 'burst', x: p.x, y: p.y, r: 1 });
          const b = world.spawn(id, p.x, p.y);
          b.alert = true;
          b.poor = true;
        }
        yield* this.wait(0.6);
        return;
      }
      case 'charge': {
        self.angle = toward(self, t);
        self.play('windup');
        if (world.rng.chance(0.5)) self.say(this.line('charge', world), 1.4);
        const speed = n('speed') * haste;
        const run = n('length') / speed;
        world.warn({ shape: 'lane', x: self.x, y: self.y, angle: self.angle, length: n('length'), width: n('width'), windup, damage: 0, owner: self, unblockable, linger: run * 0.8 });
        yield* this.wait(windup, flush);
        self.flush = 1;
        self.ghost = true;
        const hit = new Set<number>();
        let crashed = false;
        for (let s = run; s > 0; s -= TICK) {
          self.play('run', 1.3);
          self.wx = Math.cos(self.angle) * speed;
          self.wy = Math.sin(self.angle) * speed;
          for (const b of world.actors) {
            if (b.team !== 'hero' || !b.alive || hit.has(b.id) || self.gap(b.x, b.y) > b.r) continue;
            hit.add(b.id);
            // Thrown aside, not along, so one mistake does not turn into two.
            const off = Math.sign(turnTo(self.angle, toward(self, b))) || 1;
            const out = self.angle + (off * Math.PI) / 2.4;
            world.strike(b, { amount: n('damage'), x: b.x - Math.cos(out), y: b.y - Math.sin(out), knock: n('knock'), by: self, unblockable });
          }
          if (world.rng.chance(0.3)) world.emit({ type: 'stomp', x: self.x, y: self.y, r: 1 });
          const [x, y] = [self.x, self.y];
          yield;
          // Hardly moved since the last step: she ran into a wall
          if (Math.hypot(self.x - x, self.y - y) < speed * TICK * 0.3) {
            crashed = true;
            break;
          }
        }
        self.ghost = false;
        self.flush = 0;
        if (crashed) {
          world.emit({ type: 'shake', power: 6 });
          world.emit({ type: 'stomp', x: self.x, y: self.y, r: 2.6 });
          self.say(this.line('stunned', world), 2);
          yield* this.stun(self, world, n('dazed'));
        } else yield* this.wait(0.35);
        return;
      }
      case 'rain': {
        self.play('cast');
        for (let i = 0; i < n('count'); i++) {
          // The first falls where you stand, the rest where you might run.
          const spread = i === 0 ? 0 : 3.6;
          const x = t.x + world.rng.range(-spread, spread);
          const y = t.y + world.rng.range(-spread, spread);
          if (world.map.blocks(x, y)) continue;
          const seed = world.rng.int(0, 9999);
          world.warn({
            shape: 'circle', x, y, r: n('radius'), windup, damage: n('damage'), knock: 3, owner: self, unblockable, element: 'fire',
            land: (w) => {
              w.emit({ type: 'burst', x, y, r: n('radius') });
              w.hazards.push({ kind: 'patch', x, y, r: n('radius') * 0.8, left: n('burnFor'), damage: n('burnDamage'), next: 0.4, seed });
            },
          });
          yield* this.wait(n('every') / haste, () => turn(self, toward(self, t), 1.5));
        }
        yield* this.wait(0.5);
        return;
      }
      case 'breath': {
        self.angle = toward(self, t);
        self.play('cast');
        world.warn({ shape: 'cone', x: self.x + Math.cos(self.angle) * 1.6, y: self.y + Math.sin(self.angle) * 1.6, angle: self.angle, length: n('length'), spread: n('spreadDegrees') * RAD, windup, damage: 0, owner: self, unblockable, linger: n('lasts') });
        yield* this.wait(windup, flush);
        self.flush = 0;
        let next = 0;
        yield* this.wait(n('lasts'), () => {
          self.play('cast');
          const mx = self.x + Math.cos(self.angle) * 2.6;
          const my = self.y + Math.sin(self.angle) * 2.6;
          for (let i = 0; i < 2; i++) world.emit({ type: 'flames', x: mx, y: my, angle: self.angle + world.rng.range(-0.5, 0.5) * n('spreadDegrees') * RAD });
          next -= TICK;
          if (next > 0) return;
          next = n('every');
          for (const b of world.actors) {
            if (b.team !== 'hero' || !b.alive) continue;
            const off = Math.abs(turnTo(self.angle, toward(self, b)));
            if (Math.hypot(b.x - self.x, b.y - self.y) < n('length') + 1.6 && off < (n('spreadDegrees') / 2) * RAD) world.strike(b, { amount: n('damage'), x: self.x, y: self.y, knock: 1.5, by: self, kind: 'fire' });
          }
        });
        yield* this.wait(0.3);
        return;
      }
      case 'ring':
      case 'doubleRing': {
        self.play('windup');
        world.warn({ shape: 'circle', x: self.x, y: self.y, r: n('stomp'), windup, damage: n('damage'), knock: 9, owner: self, unblockable });
        yield* this.wait(windup, flush);
        self.play('attack', 1, true);
        for (let i = 0; i < n('count'); i++) {
          world.emit({ type: 'stomp', x: self.x, y: self.y, r: n('stomp') });
          world.emit({ type: 'shake', power: 4.5 });
          world.hazards.push({ kind: 'ring', x: self.x, y: self.y, r: n('stomp'), reach: n('reach'), speed: n('speed') * haste, damage: n('damage'), hit: new Set(), seed: world.rng.int(0, 999) });
          if (i + 1 < n('count')) yield* this.wait(n('gap'));
        }
        yield* this.wait(0.6);
        return;
      }
      case 'wall': {
        self.angle = toward(self, t);
        self.play('windup');
        const x = self.x + Math.cos(self.angle) * 2.4;
        const y = self.y + Math.sin(self.angle) * 2.4;
        world.warn({ shape: 'lane', x, y, angle: self.angle, length: 5, width: n('length'), windup, damage: 0, owner: self, unblockable });
        yield* this.wait(windup, flush);
        self.play('attack', 1, true);
        world.emit({ type: 'shake', power: 3 });
        world.hazards.push({ kind: 'wall', x, y, angle: self.angle, length: n('length'), went: 0, reach: n('reach'), speed: n('speed') * haste, damage: n('damage'), hit: new Set(), seed: world.rng.int(0, 999) });
        yield* this.wait(0.7);
        return;
      }
      case 'beam': {
        self.angle = toward(self, t);
        self.play('cast');
        const c = Math.cos(self.angle);
        const k = Math.sin(self.angle);
        const x = self.x + c * 2.7;
        const y = self.y + k * 2.7;
        // It burns as far as the first wall
        let length = 1;
        while (length < n('length') && !world.map.stopsShots(x + c * length, y + k * length)) length += 0.5;
        world.warn({ shape: 'lane', x, y, angle: self.angle, length, width: n('width'), windup, damage: 0, owner: self, unblockable, linger: n('lasts') });
        yield* this.wait(windup, flush);
        self.flush = 0;
        world.emit({ type: 'shake', power: 4 });
        world.hazards.push({ kind: 'beam', x, y, angle: self.angle, length, width: n('width'), left: n('lasts'), damage: n('damage'), every: n('every'), next: 0, seed: world.rng.int(0, 999) });
        yield* this.wait(n('lasts'), () => world.rng.chance(0.25) && world.emit({ type: 'shake', power: 1.8 }));
        yield* this.wait(0.35);
        return;
      }
      default:
        throw new Error(`data/bosses.json uses an attack the game does not know: "${name}".`);
    }
  }
}
