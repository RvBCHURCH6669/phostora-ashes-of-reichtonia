import json from '../../data/wildlife.json';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import type { World } from '../combat/world';
import { Actor, type Brain } from '../entities/actor';
import { Feet, toward, turn } from '../entities/brains';

interface Kind {
  health: number;
  speed: number;
  walk: number;
  flee: number;
  group: number[];
  where: string[];
  weight: number;
  radius: number;
  flies?: boolean;
  swims?: boolean;
}
export const KINDS = json.kinds as Record<string, Kind>;
/** Every animal that may turn up in the open. Their pictures have to be there before the first one does. */
export const WILD = [...Object.keys(KINDS)];

/** Grazes, looks up, goes a few steps, and is gone when somebody comes too close. */
class Grazer implements Brain {
  readonly everyOther = true;
  private state: 'rest' | 'go' | 'flee' | 'fly' | 'swim' = 'rest';
  private left = 1 + Math.random() * 3;
  private to: Point = { x: 0, y: 0 };
  private readonly feet = new Feet();
  constructor(private readonly k: Kind, readonly home: Point, /** How far it goes from its home. */ private readonly leash: number) {}

  hurt(self: Actor, world: World): void {
    this.run(self, world.hero);
  }
  private run(self: Actor, from: Point): void {
    this.state = this.k.flies ? 'fly' : 'flee';
    this.left = this.k.flies ? 5 : 2.2 + Math.random() * 1.6;
    const a = Math.atan2(self.y - from.y, self.x - from.x) + (Math.random() - 0.5) * 0.9;
    this.to = { x: self.x + Math.cos(a) * 14, y: self.y + Math.sin(a) * 14 };
  }
  think(self: Actor, world: World): void {
    const { k } = this;
    const step = TICK * 2;
    this.left -= step;
    const h = world.hero;
    const far = Math.hypot(h.x - self.x, h.y - self.y);
    if (this.state === 'fly') {
      // Up and away. Once it is high enough nobody sees it land
      self.aloft = true;
      self.z = Math.min(9, self.z + step * 3.2);
      const a = toward(self, this.to);
      self.wx = Math.cos(a) * k.speed;
      self.wy = Math.sin(a) * k.speed;
      self.angle = a;
      self.play('fly', 1.2);
      if (this.left < 0 || self.z > 8.5) self.gone = true;
      return;
    }
    const wet = world.map.cell(self.x, self.y);
    const swims = !!k.swims && (wet === 'water' || wet === 'shallow');
    if (this.state === 'flee') {
      const a = toward(self, this.to);
      self.wx = Math.cos(a) * k.speed;
      self.wy = Math.sin(a) * k.speed;
      this.feet.steer(self);
      turn(self, Math.atan2(self.wy, self.wx), 12);
      self.play('run', 1);
      if (this.left < 0) {
        this.state = 'rest';
        this.left = 1;
      }
      return;
    }
    // A fight is louder than any step
    const near = k.flee * (world.inCombat ? 2 : Math.hypot(h.wx, h.wy) > 1 ? 1 : 0.6);
    if ((far < near && k.flee > 0) || (world.inCombat && far < 9 && this.leash > 8)) return this.run(self, h);
    if (this.state === 'go') {
      const d = Math.hypot(this.to.x - self.x, this.to.y - self.y);
      const a = toward(self, this.to);
      self.wx = Math.cos(a) * k.walk;
      self.wy = Math.sin(a) * k.walk;
      this.feet.steer(self);
      turn(self, a, 4);
      self.play(swims ? 'swim' : 'walk', Math.max(0.6, k.walk / 1.4));
      if (d < 0.4 || this.left < 0) {
        this.state = 'rest';
        this.left = 1.5 + Math.random() * 5;
      }
      return;
    }
    self.play(swims ? 'swim' : this.left % 4 > 1.6 ? (self.figure in FOOD ? FOOD[self.figure]! : 'idle') : 'idle', 1);
    if (this.left > 0) return;
    const a = Math.random() * 6.283;
    const r = Math.random() * Math.min(this.leash, 5);
    const back = Math.hypot(self.x - this.home.x, self.y - this.home.y) > this.leash;
    this.to = back ? { ...this.home } : { x: self.x + Math.cos(a) * r, y: self.y + Math.sin(a) * r };
    // Nobody swims who cannot, and nobody who can walks far
    const c = world.map.cell(this.to.x, this.to.y);
    if (world.map.blocks(this.to.x, this.to.y) ? !(k.swims && c === 'water') : swims && c !== 'water' && c !== 'shallow' && Math.random() < 0.8) return;
    this.state = 'go';
    this.left = 5;
  }
}
/** What each of them does with its head down. */
const FOOD: Record<string, string> = { deer: 'graze', doe: 'graze', cow: 'graze', sheep: 'graze', ram: 'graze', horse: 'graze', fox: 'graze', chicken: 'peck', hen: 'peck', goose: 'peck', duck: 'peck', bird: 'peck', bluebird: 'peck', gull: 'peck' };

export interface Pen {
  /** The middle of the yard, and how far the animals go from it. */
  x: number;
  y: number;
  r: number;
  kinds: string[];
  n: number;
}

/** Keeps a handful of animals around the hero, never in sight when they come or go. */
export class Wildlife {
  private readonly wild: Actor[] = [];
  private readonly pens: { pen: Pen; here: Actor[]; lost: number }[];
  private wait = 0;
  constructor(private readonly world: World, pens: readonly Pen[], private readonly kinds: readonly string[], private readonly villages: readonly { x: number; y: number; r: number }[]) {
    this.pens = pens.map((pen) => ({ pen, here: [], lost: 0 }));
  }
  private share(): number {
    return settings.wildlife === 'off' ? 0 : settings.wildlife === 'low' ? json.lowShare : 1;
  }
  get count(): number {
    return this.wild.length + this.pens.reduce((n, p) => n + p.here.length, 0);
  }
  private make(kind: string, x: number, y: number, home: Point, leash: number): Actor {
    const k = KINDS[kind]!;
    const a = this.world.enter(new Actor('wild', kind, kind, kind, k.health, k.radius, 0, 0.8, 0), x, y);
    a.brain = new Grazer(k, home, leash);
    a.angle = Math.random() * 6.283;
    a.gliding = !!k.swims;
    return a;
  }
  private where(x: number, y: number): string {
    const { map } = this.world;
    if (this.villages.some((v) => Math.hypot(v.x - x, v.y - y) < v.r)) return 'village';
    for (let j = -2; j <= 2; j += 2) for (let i = -2; i <= 2; i += 2) if (/water|shallow/.test(map.cell(x + i, y + j))) return 'water';
    if (map.cell(x, y) === 'sand') return 'shore';
    let trees = 0;
    for (let a = 0; a < 8; a++) if (map.blocks(x + Math.cos(a * 0.785) * 4, y + Math.sin(a * 0.785) * 4)) trees++;
    return trees > 1 ? 'wood' : 'meadow';
  }

  /** At night one of them sits in a tree and looks at everybody. */
  private owl: Actor | null = null;
  private watch(): void {
    const { world: w } = this;
    const night = w.day < 0.2 || w.day > 0.84;
    const far = this.owl ? Math.hypot(this.owl.x - w.hero.x, this.owl.y - w.hero.y) : 99;
    if (this.owl && (!night || far > 40 || !this.share())) {
      this.owl.gone = true;
      this.owl = null;
    }
    if (this.owl || !night || !this.share() || !w.map.data.grow) return;
    const trees = w.map.data.objects.filter((o) => o.type === 'tree' && Math.abs(Math.hypot(o.x - w.hero.x, o.y - w.hero.y) - 15) < 7);
    if (!trees.length) return;
    const t = w.rng.pick(trees);
    const a = (this.owl = w.enter(new Actor('folk', 'owl', 'Owl', 'owl', 9, 0.1), t.x, t.y + 0.06));
    a.z = 2.5;
    a.aloft = a.untouchable = a.ghost = true;
  }

  tick(): void {
    if ((this.wait -= TICK) > 0) return;
    this.wait = 0.3;
    const { world: w } = this;
    const { rng, hero: h } = w;
    const share = this.share();
    this.watch();
    // ---- The yards: only those the hero is near
    for (const p of this.pens) {
      const far = Math.hypot(p.pen.x - h.x, p.pen.y - h.y);
      const want = share && far < 34 ? Math.max(1, Math.round(p.pen.n * share)) : 0;
      for (let i = p.here.length - 1; i >= 0; i--) {
        const a = p.here[i]!;
        if (!a.alive || a.gone) {
          p.here.splice(i, 1);
          // Whatever was killed does not stand up again behind your back
          p.lost++;
        } else if (far > 44 || !share) {
          a.gone = true;
          p.here.splice(i, 1);
        }
      }
      if (far > 60) p.lost = 0;
      while (p.here.length + p.lost < want) {
        const a = rng.range(0, 6.283);
        const r = Math.sqrt(rng.next()) * p.pen.r * 0.7;
        p.here.push(this.make(p.pen.kinds[(p.here.length + p.lost) % p.pen.kinds.length]!, p.pen.x + Math.cos(a) * r, p.pen.y + Math.sin(a) * r, { x: p.pen.x, y: p.pen.y }, p.pen.r));
      }
    }
    // ---- Whatever lives outside
    for (let i = this.wild.length - 1; i >= 0; i--) {
      const a = this.wild[i]!;
      if (a.gone || !a.alive) this.wild.splice(i, 1);
      else if (Math.hypot(a.x - h.x, a.y - h.y) > json.gone || !share) {
        a.gone = true;
        this.wild.splice(i, 1);
      }
    }
    const most = Math.round(json.most[settings.quality] * share);
    if (this.wild.length >= most || w.inCombat || !this.kinds.length) return;
    const a = rng.range(0, 6.283);
    const d = rng.range(json.ring[0]!, json.ring[1]!);
    const [x, y] = [h.x + Math.cos(a) * d, h.y + Math.sin(a) * d * 0.85];
    if (x < 2 || y < 2 || x > w.map.w - 2 || y > w.map.h - 2) return;
    const place = this.where(x, y);
    const c = w.map.cell(x, y);
    const fit = this.kinds.filter((k) => KINDS[k]!.where.includes(place) && (!w.map.blocks(x, y) || (KINDS[k]!.swims && c === 'water')));
    if (!fit.length) return;
    let roll = rng.next() * fit.reduce((n, k) => n + KINDS[k]!.weight, 0);
    const kind = fit.find((k) => (roll -= KINDS[k]!.weight) < 0) ?? fit[0]!;
    const n = Math.min(most - this.wild.length, rng.int(KINDS[kind]!.group[0]!, KINDS[kind]!.group[1]!));
    for (let i = 0; i < n; i++) {
      const [px, py] = [x + rng.range(-1.6, 1.6), y + rng.range(-1.4, 1.4)];
      if (w.map.blocks(px, py) && !(KINDS[kind]!.swims && w.map.cell(px, py) === 'water')) continue;
      this.wild.push(this.make(kind, px, py, { x, y }, 11));
    }
  }
}
