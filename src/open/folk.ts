import { people } from '../core/folk';
import { folkFigure } from '../core/folk';
import { TICK } from '../core/loop';
import { hash2 } from '../core/rng';
import { settings, type Point } from '../core/settings';
import type { World } from '../combat/world';
import type { Actor, Brain } from '../entities/actor';
import { Feet, toward, turn } from '../entities/brains';
import { Grid } from '../world/grid';
import type { MapData, MapObject } from '../world/map';
import { doorOf, SIZES, VILLAGES, type VillagePlan } from '../world/village';
import { inSight } from '../story/follow';

const D = people.day;
const WORDS = people.words as Record<string, string[]>;

/** A place to be, which way to look there, and what to do. */
export interface Spot extends Point {
  face?: number;
  clip?: string;
  /** Goes a few steps to and fro here instead of standing still. */
  roam?: number;
}
/** Somebody with a home. They exist also while they sleep and nobody can see them. */
export interface Resident {
  id: string;
  figure: string;
  job: string;
  mix: string;
  home: Point;
  work: Spot;
  noon: Spot;
  evening: Spot;
  /** Everybody has their own clock: a little early, or a little late. */
  off: number;
  actor: Actor | null;
}
export type Hour = 'sleep' | 'home' | 'work' | 'noon' | 'evening';
/** What somebody does at this hour of the day. */
export function hourOf(day: number, off = 0): Hour {
  const t = (day + off + 1) % 1;
  if (t < D.wake || t > D.sleep) return 'sleep';
  if (t < D.work) return 'home';
  if (t < D.noon) return 'work';
  if (t < D.after) return 'noon';
  if (t < D.evening) return 'work';
  return 'evening';
}

/** Goes where the hour says, and does there what has to be done. */
class Routine implements Brain {
  readonly everyOther = true;
  private hour: Hour | null = null;
  private to: Spot;
  private path: Point[] = [];
  private wait = 0;
  private stuck = 0;
  private was: Point = { x: 0, y: 0 };
  private readonly feet = new Feet();
  /** Somebody is speaking with them. */
  busy = 0;
  constructor(private readonly r: Resident, private readonly town: Townsfolk) {
    this.to = r.work;
  }
  think(self: Actor, world: World): void {
    const { r } = this;
    const step = TICK * 2;
    if (this.busy > 0) {
      this.busy -= step;
      turn(self, toward(self, world.hero), 8);
      self.play(self.bark ? 'talk' : 'idle', 0.9);
      return;
    }
    const hour = hourOf(world.day, r.off);
    if (hour !== this.hour) {
      this.hour = hour;
      this.to = hour === 'work' ? r.work : hour === 'noon' ? r.noon : hour === 'evening' ? r.evening : r.home;
      this.path = [];
      this.wait = 0;
    }
    // Whoever hears swords goes inside, or at least stops
    if (world.inCombat && Math.hypot(world.hero.x - self.x, world.hero.y - self.y) < 12) {
      const foe = world.nearestFoe(self, 7);
      if (foe) {
        const a = toward(self, foe) + Math.PI;
        self.wx = Math.cos(a) * 3.2;
        self.wy = Math.sin(a) * 3.2;
        this.feet.steer(self);
        turn(self, a, 10);
        self.play(self.figure.includes('_boy_') || self.figure.includes('_girl_') ? 'run' : 'walk', 1.3);
        return;
      }
    }
    const far = Math.hypot(this.to.x - self.x, this.to.y - self.y);
    const child = r.job === 'boy' || r.job === 'girl';
    if (far > 0.5) {
      if ((this.wait -= step) <= 0 && this.town.mayThink()) {
        this.wait = 6;
        this.path = this.town.grid.path(self, this.to);
        // Nobody looks, and it is a long way: they are simply there
        if (far > 14 && !inSight(world, self) && !inSight(world, this.to)) {
          self.put(this.to.x, this.to.y);
          return;
        }
      }
      while (this.path.length > 1 && Math.hypot(this.path[0]!.x - self.x, this.path[0]!.y - self.y) < 0.7) this.path.shift();
      const next = this.path[0] ?? this.to;
      const speed = child ? 2.8 : 1.35 + (r.off + 0.02) * 6;
      const a = toward(self, next);
      self.wx = Math.cos(a) * speed;
      self.wy = Math.sin(a) * speed;
      this.feet.steer(self);
      turn(self, Math.atan2(self.wy, self.wx), 8);
      self.play(child ? 'run' : 'walk', speed / (child ? 3.4 : 2.1));
      this.stuck = Math.hypot(self.x - this.was.x, self.y - this.was.y) < speed * step * 0.2 ? this.stuck + step : 0;
      this.was = { x: self.x, y: self.y };
      if (this.stuck > 3) {
        this.stuck = 0;
        this.wait = 0;
        if (!inSight(world, self)) self.put(this.to.x, this.to.y);
      }
      return;
    }
    if (hour === 'sleep' || hour === 'home') {
      // In through the door
      if (hour === 'sleep') this.town.sleep(r);
      else self.play('idle');
      return;
    }
    if (this.to.roam) {
      // Round and round, as children do, or up and down between the rows
      const q = world.time * (child ? 1.4 : 0.35) + r.off * 90;
      const [x, y] = [this.to.x + Math.cos(q) * this.to.roam, this.to.y + Math.sin(q * (child ? 1 : 0.7)) * this.to.roam * 0.6];
      const d = Math.hypot(x - self.x, y - self.y);
      if (child || Math.sin(world.time * 0.4 + r.off * 50) > 0.1) {
        const a = Math.atan2(y - self.y, x - self.x);
        const v = Math.min(child ? 3 : 1.2, d * 4);
        self.wx = Math.cos(a) * v;
        self.wy = Math.sin(a) * v;
        this.feet.steer(self);
        turn(self, a, 9);
        self.play(v > 0.25 ? (child ? 'run' : 'walk') : 'idle', Math.max(0.5, v / (child ? 3 : 2)));
      } else self.play(this.to.clip ?? 'idle', 0.9);
      return;
    }
    turn(self, this.to.face ?? Math.PI / 2, 5);
    const clip = this.to.clip ?? 'idle';
    self.play(clip === 'talk' && Math.floor(world.time / 3.4 + r.off * 40) % 2 ? 'idle' : clip, 0.9);
    // Sparks fly from the anvil
    if (clip === 'hammer' && (world.ticks + self.id) % 96 < 2) world.emit({ type: 'block', actor: self, angle: self.angle, parry: false });
  }
}

const SOUTH = Math.PI / 2;
/** Everybody who lives in one village, with their homes and their work, all out of its plan. */
export function settle(v: VillagePlan & { id: string }, mix: string, most: number): Resident[] {
  const at = (x: number, y: number): Point => ({ x: v.x + x, y: v.y + y });
  const homes = v.houses.filter(([k]) => /farmhouse|cottage|homestead|blackhouse|croft|towerhouse|mill|bakehouse/.test(k)).map(([k, x, y, look]) => at(x + doorOf(k, SIZES[k]?.[0] ?? 5, look), y + 0.55));
  if (!homes.length) return [];
  const roll = (n: number, k: number): number => hash2(Math.round(v.x) + n * 13, Math.round(v.y) + k * 29, 91);
  const house = (kind: string): Point | null => {
    const q = v.houses.find(([k]) => k === kind);
    return q ? at(q[1] + (SIZES[kind]?.[0] ?? 5) / 2, q[2]) : null;
  };
  const props = (type: RegExp): Point[] => (v.props ?? []).filter(([t, , , when]) => type.test(t) && when !== 'war').map(([, x, y]) => at(x, y));
  const yards = (kind: string): (Point & { w: number; h: number })[] => (v.yards ?? []).filter(([k]) => k === kind).map(([, x, y, w, h]) => ({ ...at(x + w / 2, y + h / 2), w, h }));
  const well = props(/^well$/)[0] ?? at(0, 1.4);
  /** Not inside a house, behind a fence, or on top of something. */
  const open = (p: Point): boolean => {
    const [x, y] = [p.x - v.x, p.y - v.y];
    if (v.houses.some(([k, hx, hy]) => x > hx - 0.7 && x < hx + (SIZES[k]?.[0] ?? 5) + 0.7 && y > hy - (SIZES[k]?.[1] ?? 4) - 0.7 && y < hy + 0.5)) return false;
    if ((v.yards ?? []).some(([k, yx, yy, w, h]) => k !== 'market' && x > yx - 0.6 && x < yx + w + 0.6 && y > yy - 0.6 && y < yy + h + 0.5)) return false;
    return !(v.props ?? []).some(([t, px, py, when]) => when !== 'war' && !/^(streetlight|flowers)/.test(t) && Math.hypot(px - x, py - y) < 0.95);
  };
  const benches = props(/^bench$/);
  // ---- Who has a trade
  const jobs: { job: string; work: Spot }[] = [];
  const forge = house('forge') ?? house('smithy');
  if (forge) jobs.push({ job: 'smith', work: { x: forge.x + 0.2, y: forge.y + 1, face: -SOUTH, clip: 'hammer' } });
  const bakery = house('bakehouse');
  if (bakery) jobs.push({ job: 'baker', work: { x: bakery.x + 0.6, y: bakery.y + 0.7, face: -SOUTH, clip: 'knead' } });
  const mill = house('mill');
  if (mill) jobs.push({ job: 'miller', work: { x: mill.x - 1, y: mill.y + 1.6, roam: 1.6 } });
  const chapel = house('chapel') ?? house('kirk') ?? props(/shrine|high_cross/)[0];
  if (chapel) jobs.push({ job: 'priest', work: { x: chapel.x, y: chapel.y + 1.2, face: -SOUTH, clip: 'pray' } });
  for (const y of yards('market')) for (let i = 0; i < 2; i++) jobs.push({ job: 'trader', work: { x: y.x - y.w / 2 + 3.3 + i * 4, y: y.y + 0.9, face: SOUTH, clip: 'talk' } });
  if (v.houses.some(([k]) => /watchtower|broch|towerhouse/.test(k))) {
    const q = v.houses.find(([k]) => /watchtower|broch|towerhouse/.test(k))!;
    jobs.push({ job: 'guard', work: { ...at(q[1] - 0.9, q[2] + 1.2), roam: 2.4 } });
  }
  for (const y of yards('fold')) jobs.push({ job: 'shepherd', work: { x: y.x, y: y.y + y.h / 2 + 0.9, face: -SOUTH, roam: 1.4 } });
  for (const p of props(/^saw_horse$/)) jobs.push({ job: 'woodcutter', work: { x: p.x - 0.3, y: p.y + 0.75, face: -SOUTH, clip: 'hammer' } });
  for (const p of props(/^mine_mouth$/)) jobs.push({ job: 'miner', work: { x: p.x + 2.9, y: p.y + 0.7, face: -SOUTH, clip: 'hammer' } }, { job: 'miner', work: { x: p.x - 0.2, y: p.y + 1.5, roam: 1.1 } });
  for (const p of props(/^craft_forge$/)) if (!forge) jobs.push({ job: 'smith', work: { x: p.x + 0.5, y: p.y + 1.3, face: -SOUTH, clip: 'hammer' } });
  for (const p of props(/^fish_rack$/)) jobs.push({ job: 'fisher', work: { x: p.x, y: p.y + 0.6, face: -SOUTH, clip: 'pick' } });
  for (const p of props(/^crab_pot$/).slice(0, 1)) jobs.push({ job: 'fisher', work: { x: p.x - 0.8, y: p.y + 0.5, face: 0, clip: 'sit' } });
  for (const p of props(/^craft_alchemy$/)) jobs.push({ job: 'hunter', work: { x: p.x, y: p.y + 0.8, face: -SOUTH, clip: 'pick' } });
  for (const p of props(/^craft_bench$/)) if (!forge && jobs.length) jobs.push({ job: 'farmer', work: { x: p.x, y: p.y + 0.8, face: -SOUTH, clip: 'talk' } });
  // ---- And all the others
  const rows: Spot[] = [...yards('garden').map((y, i) => ({ x: y.x, y: y.y + y.h / 2 + 0.7, face: -SOUTH, clip: i % 2 ? 'dig' : 'pick' })), ...yards('vines').flatMap((y) => [{ x: y.x - y.w / 4, y: y.y + y.h / 2 + 0.4, face: -SOUTH, clip: 'pick' }, { x: y.x + y.w / 4, y: y.y + y.h / 2 + 0.6, face: -SOUTH, clip: 'pick' }]), ...yards('hay').map((y) => ({ x: y.x, y: y.y + y.h / 2 + 0.9, face: -SOUTH, clip: 'dig' })), ...yards('orchard').map((y) => ({ x: y.x, y: y.y + 0.2, face: -SOUTH, clip: 'pick' }))];
  const washing = props(/^washing$/);
  const want = Math.min(most, Math.max(6, jobs.length + 2, Math.round(homes.length * people.perHouse)));
  let garden = 0;
  let clothes = 0;
  let play = 0;
  for (let i = 0; jobs.length < want; i++) {
    const job = people.village[i % people.village.length]!;
    let work: Spot;
    if (job === 'boy' || job === 'girl') {
      let a = 0.7 + play++ * 2.1;
      const spot = (): Point => ({ x: well.x + Math.cos(a) * 2.6, y: well.y + 0.4 + Math.sin(a) * 2.2 });
      for (let n = 0; n < 12 && !open(spot()); n++) a += 0.55;
      work = { ...spot(), roam: 1.7 };
    }
    else if (job === 'elder' || job === 'granny') {
      const b = benches[i % Math.max(1, benches.length)];
      work = b ? { x: b.x, y: b.y + 0.3, face: SOUTH, clip: 'sit' } : { x: well.x + 1.2, y: well.y + 0.8, face: Math.PI, clip: 'talk' };
    } else if (job === 'maid') {
      const q = homes[i % homes.length]!;
      work = { x: q.x + 1, y: q.y + 0.9, face: 0.4, clip: 'sweep' };
    } else if (job === 'wife' && washing.length && clothes < washing.length) {
      const q = washing[clothes++]!;
      work = { x: q.x, y: q.y - 0.7, face: SOUTH, clip: 'pick' };
    } else if (job === 'traveller') work = { x: well.x - 1.2, y: well.y + 0.9, face: 0.3, clip: 'talk' };
    else if (rows.length && garden < rows.length) work = rows[garden++]!;
    else {
      let a = roll(i, 3) * 6.283;
      const spot = (): Point => ({ x: v.x + Math.cos(a) * (v.r - 3), y: v.y + Math.sin(a) * (v.r - 5) });
      for (let n = 0; n < 12 && !open(spot()); n++) a += 0.55;
      work = { ...spot(), face: a, clip: job === 'wife' ? 'pick' : 'dig' };
    }
    jobs.push({ job, work });
  }
  return jobs.slice(0, want).map(({ job, work }, i) => {
    const home = homes[Math.floor(roll(i, 5) * homes.length)]!;
    const n = Math.floor(roll(i, 6) * 4);
    const around = (p: Point, far: number, clip = 'talk'): Spot => {
      let a = (i / Math.max(3, want)) * 6.283 * 2.6;
      const spot = (): Point => ({ x: p.x + Math.cos(a) * far, y: p.y + 0.6 + Math.sin(a) * far * 0.7 });
      for (let n = 0; n < 12 && !open(spot()); n++) a += 0.55;
      return { ...spot(), face: a + Math.PI, clip };
    };
    const child = job === 'boy' || job === 'girl';
    const bench = benches[i % Math.max(1, benches.length)];
    return {
      id: `${v.id}-${i}`, job, mix, figure: folkFigure(mix, job, roll(i, 7), n), home, work,
      noon: i % 3 === 0 && bench ? { x: bench.x, y: bench.y + 0.3, face: SOUTH, clip: 'sit' } : around(well, 1.5 + (i % 2) * 0.7),
      evening: child ? { ...around(well, 2.3), roam: 1.4 } : i % 4 === 0 ? { ...home, y: home.y + 0.7, face: SOUTH, clip: 'idle' } : around(well, 2.1 + (i % 3) * 0.6),
      off: (roll(i, 8) - 0.5) * 0.04, actor: null,
    };
  });
}

/** Everybody who has to be drawn in this area, as many different ones as the device can take. */
export function residents(map: MapData, mix: string): Resident[] {
  const Q = settings.quality;
  const ids = map.villages ?? [];
  const plans = ids.map((id) => ({ ...VILLAGES[id]!, id }));
  const houses = plans.reduce((n, v) => n + v.houses.length, 0) || 1;
  const all = plans.flatMap((v) => settle(v, mix, Math.max(6, Math.round((people.most[Q] * v.houses.length) / houses) + 2)));
  // Too many different faces take too long to draw: the last ones look like the first ones of their trade
  const kinds = new Map<string, string>();
  for (const r of all) {
    if (kinds.has(r.figure)) continue;
    if (kinds.size < people.kinds[Q]) kinds.set(r.figure, r.figure);
    else kinds.set(r.figure, [...kinds.values()].find((k) => k.includes(`_${r.job}_`)) ?? [...kinds.values()][kinds.size % people.kinds[Q]]!);
  }
  return all.map((r) => ({ ...r, figure: kinds.get(r.figure)! }));
}

/** The people of all villages of an area. Those who sleep are not there. */
export class Townsfolk {
  readonly grid: Grid;
  private thought = 0;
  private wait = 0;
  constructor(private readonly world: World, readonly all: Resident[]) {
    this.grid = new Grid(world.map);
    for (const r of all) this.wake(r, true);
  }
  /** Looking for a way is hard work: only one of them does it at a time. */
  mayThink(): boolean {
    if (this.thought === this.world.ticks) return false;
    this.thought = this.world.ticks;
    return true;
  }
  private wake(r: Resident, first = false): void {
    if (r.actor || hourOf(this.world.day, r.off) === 'sleep') return;
    const hour = hourOf(this.world.day, r.off);
    const at = first ? (hour === 'work' ? r.work : hour === 'noon' ? r.noon : hour === 'evening' ? r.evening : r.home) : r.home;
    const p = this.grid.free(at);
    const a = this.world.join(r.figure, '', 'folk', p.x, p.y, 40);
    a.brain = new Routine(r, this);
    if (r.job === 'boy' || r.job === 'girl') a.r = 0.24;
    r.actor = a;
  }
  sleep(r: Resident): void {
    if (r.actor) r.actor.gone = true;
    r.actor = null;
  }
  tick(): void {
    if ((this.wait -= TICK) > 0) return;
    this.wait = 1;
    for (const r of this.all) if (!r.actor) this.wake(r);
  }
  /** Something to say to whoever greets them. */
  greet(r: Resident): void {
    const a = r.actor;
    if (!a) return;
    const { rng, day } = this.world;
    const list = day < 0.22 || day > 0.86 ? WORDS.night! : /^(boy|girl)$/.test(r.job) ? WORDS.children! : r.figure.includes('wood_elf') ? WORDS.wood_elf! : (WORDS[r.mix] ?? WORDS.reichtonia!);
    a.say(rng.pick(list), 3.2);
    (a.brain as Routine).busy = 3.4;
  }
  hold(a: Actor, seconds: number): void {
    if (a.brain instanceof Routine) a.brain.busy = seconds;
  }
}
/** The yards of all villages of an area, with whoever lives in them. */
export function pensOf(map: MapData): { x: number; y: number; r: number; kinds: string[]; n: number }[] {
  const out: { x: number; y: number; r: number; kinds: string[]; n: number }[] = [];
  for (const id of map.villages ?? []) {
    const v = VILLAGES[id]!;
    let i = 0;
    for (const [kind, x, y, w, h] of v.yards ?? []) if (kind === 'fold') out.push({ x: v.x + x + w / 2, y: v.y + y + h / 2, r: Math.min(w, h) / 2 - 0.3, kinds: [['cow'], ['sheep', 'sheep', 'ram'], ['cow', 'sheep']][(i++ + id.length) % 3]!, n: w > 6 ? 4 : 3 });
    const near = (o: MapObject | undefined, kinds: string[], n: number, r: number): void => {
      if (o) out.push({ x: o.x + 1, y: o.y + 1.4, r, kinds, n });
    };
    const thing = (type: string): MapObject | undefined => {
      const p = v.props?.find(([t, , , when]) => t === type && when !== 'war');
      return p ? { type, x: v.x + p[1], y: v.y + p[2] } : undefined;
    };
    near(thing('coop') ?? thing('hay') ?? thing('haystack'), ['chicken', 'hen'], 4, 2.6);
    near(thing('well'), id.length % 2 ? ['dog'] : ['cat', 'dog'], id.length % 2 ? 1 : 2, 5);
    const stable = v.houses.find(([k]) => k === 'stable');
    if (stable) out.push({ x: v.x + stable[1] + 3, y: v.y + stable[2] + 2, r: 2, kinds: ['horse'], n: 1 });
  }
  return out;
}
