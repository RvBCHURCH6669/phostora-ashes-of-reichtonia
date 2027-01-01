import questsJson from '../../data/quests.json';
import type { Rarity } from '../core/data';
import { folkFigure } from '../core/folk';
import { goods } from '../core/items';
import { TICK } from '../core/loop';
import { hash2 } from '../core/rng';
import type { Point } from '../core/settings';
import { t } from '../core/strings';
import { Feet, toward, turn } from '../entities/brains';
import { finds } from '../combat/loot';
import type { World } from '../combat/world';
import { Actor, type Brain } from '../entities/actor';
import { Bystander } from '../entities/allies';
import { inSight } from '../story/follow';
import type { Line } from '../story/talk';
import type { Script, Story } from '../story/story';
import { Grid } from '../world/grid';
import type { Townsfolk } from './folk';
import type { Threats } from './foes';
import type { OpenState, TaskState } from './state';
import { KINDS } from './wildlife';

interface Giver {
  job: string;
  /** A village, or a place on the map. */
  at: string | [number, number];
  name: string;
  figure?: string;
}
export interface Task {
  id: string;
  area: string;
  giver: Giver;
  kind: 'animal' | 'child' | 'fetch' | 'herbs' | 'repair' | 'hunt' | 'camp' | 'letter' | 'escort' | 'chest' | 'bring';
  title: string;
  goal: string;
  ask: string[];
  yes: string;
  no: string;
  wait: string;
  done: string[];
  what?: string;
  n?: number;
  to?: [number, number];
  /** For a repair: where the broken thing stands. */
  at?: [number, number];
  r?: number;
  where?: string;
  night?: boolean;
  target?: Giver & { area: string };
  foes?: Record<string, number>;
  level: number;
  /** For `bring`: everything that is asked for. Where it comes from does not matter. */
  needs?: Record<string, number>;
  reward: { coins: number; xp: number; goods?: Record<string, number>; gear?: Rarity };
}
export const TASKS = questsJson.list as unknown as Task[];
const REFRESH = questsJson.refresh;
const byId = new Map(TASKS.map((q) => [q.id, q]));

/** What a task still asks for, in words. */
export function goalOf(q: Task, s: TaskState): string {
  if (s.s === 'found') return q.kind === 'letter' ? '' : t('task.back', { who: q.giver.name });
  if (q.needs) return q.goal.replace('{k}', String(s.n)).replace('{n}', String(Object.values(q.needs).reduce((n, k) => n + k, 0)));
  return q.goal.replace('{n}', String(q.n ?? 1)).replace('{k}', String(s.n));
}
/** Everybody a task needs in this area: their pictures have to be ready. */
export function taskFigures(area: string): string[] {
  const out: string[] = [];
  for (const q of TASKS) {
    for (const g of [q.area === area ? q.giver : null, q.target?.area === area ? q.target : null]) if (g && typeof g.at !== 'string') out.push(faceOf(area, g));
    if ((q.where ?? q.area) === area && q.what && (q.kind === 'animal' || q.kind === 'child')) out.push(q.what);
    if ((q.where ?? q.area) === area && q.kind === 'chest') out.push('chest', 'chest_open');
    if (q.kind === 'repair' && q.area === area) out.push('wreck', 'cart');
  }
  return out;
}
const MIX: Record<string, string> = { cove: 'brandaria', pass: 'brandaria', the_wall: 'brandaria', old_road: 'brandaria', midstad: 'brandaria', march: 'reichtonia', tripolis_street: 'reichtonia', tripolis_docks: 'reichtonia' };
const faceOf = (area: string, g: Giver): string => g.figure ?? folkFigure(MIX[area] ?? 'reichtonia', g.job, 0.1, g.name.length % 4);

/** Walks behind the hero until they are home. */
class Tail implements Brain {
  private readonly feet = new Feet();
  constructor(private readonly walk: string, private readonly run: string, private readonly speed: number) {}
  think(self: Actor, world: World): void {
    const h = world.hero;
    const d = Math.hypot(h.x - self.x, h.y - self.y);
    if (d > 16 && !inSight(world, self)) {
      const p = world.spotNear(h, 1.4, 3, 0.3);
      self.put(p.x, p.y);
      return;
    }
    if (d < 1.5) {
      turn(self, toward(self, h), 5);
      self.play('idle');
      return;
    }
    const v = Math.min(this.speed, 1 + d);
    let a = toward(self, h);
    if (!world.map.wayClear(self, h)) a = world.flow.way(self) ?? a;
    self.wx = Math.cos(a) * v;
    self.wy = Math.sin(a) * v;
    this.feet.steer(self);
    turn(self, a, 9);
    self.play(v > 3 ? this.run : this.walk, v / 2.6);
  }
}
/** Goes ahead along a way, and waits for the hero at every corner. */
class Ahead implements Brain {
  private readonly feet = new Feet();
  halted = false;
  constructor(readonly way: Point[], private readonly over: () => void) {}
  think(self: Actor, world: World): void {
    const h = world.hero;
    const to = this.way[0];
    const far = Math.hypot(h.x - self.x, h.y - self.y);
    if (!to) return this.over();
    if (this.halted || far > 9 || world.inCombat) {
      turn(self, toward(self, h), 4);
      self.play('idle', world.inCombat ? 2 : 0.8);
      return;
    }
    if (Math.hypot(to.x - self.x, to.y - self.y) < 0.8) return void this.way.shift();
    const a = toward(self, to);
    self.wx = Math.cos(a) * 2.7;
    self.wy = Math.sin(a) * 2.7;
    this.feet.steer(self);
    turn(self, a, 7);
    self.play('walk', 1.2);
  }
}

/** All small tasks of the area the hero is in: who asks, what has to be done, and what it is worth. */
export class Errands {
  private readonly people = new Map<string, Actor>();
  private readonly helpers = new Map<string, Actor>();
  private wait = 0;
  private marks: World['marks'] = [];
  constructor(private readonly s: Story, private readonly state: OpenState, private readonly folk: Townsfolk | null, private readonly threats: Threats, private readonly now: () => number) {
    for (const q of TASKS) {
      if (q.area === this.area) this.person(`giver-${q.id}`, q.giver, () => this.meet(q));
      if (q.target?.area === this.area) this.person(`target-${q.id}`, q.target, () => this.bring(q));
    }
    for (const q of TASKS) if (this.on(q)?.s === 'on') this.begin(q);
    threats.onCleared = (id) => {
      for (const q of TASKS) if (q.kind === 'camp' && q.what === id && q.area === this.area && this.on(q)?.s === 'on') this.found(q);
    };
  }
  private get area(): string {
    return this.s.world.map.data.id;
  }
  /** The state of a task that is under way, or null. */
  on(q: Task): TaskState | null {
    const s = this.state.tasks[q.id];
    return s && s.s !== 'done' ? s : null;
  }
  /** Does anybody ask for this right now? */
  open(q: Task): boolean {
    const s = this.state.tasks[q.id];
    return !s || (s.s === 'done' && this.now() > s.day + REFRESH);
  }
  private readonly found = (q: Task): void => {
    const s = this.on(q);
    if (!s || s.s === 'found') return;
    s.s = 'found';
    this.keep();
    this.s.screen.news(q.title, goalOf(q, s) || t('task.done'));
  };
  private keep(): void {
    this.state.keep(this.s.flags);
    this.s.mark(this.s.place);
  }

  // ---- People ----
  /** Somebody who already lives here, or somebody who stands there all day. */
  private person(key: string, g: Giver, act: () => void): void {
    const { s, folk } = this;
    if (typeof g.at === 'string') {
      const r = folk?.all.find((x) => x.id.startsWith(`${g.at as string}-`) && x.job === g.job && ![...this.named].includes(x.id)) ?? folk?.all.find((x) => x.id.startsWith(`${g.at as string}-`) && ![...this.named].includes(x.id));
      if (r) {
        this.named.add(r.id);
        this.lives.set(key, r.id);
      }
      this.acts.set(key, act);
      return;
    }
    const p = this.free({ x: g.at[0], y: g.at[1] });
    const who = faceOf(this.area, g);
    const a = s.world.join(who, '', 'folk', p.x, p.y, 60);
    a.brain = new Bystander(p, Math.PI / 2);
    a.angle = Math.PI / 2;
    this.people.set(key, a);
    this.acts.set(key, act);
    s.world.uses.push({ x: p.x, y: p.y, r: 1.8, label: 'use.talk', on: a, act });
  }
  private readonly named = new Set<string>();
  private readonly lives = new Map<string, string>();
  private readonly acts = new Map<string, () => void>();
  /** Residents who have something to say about a task. */
  actFor(resident: string): (() => void) | null {
    for (const [key, id] of this.lives) if (id === resident && this.wants(key)) return this.acts.get(key)!;
    return null;
  }
  private who(key: string): Actor | null {
    const id = this.lives.get(key);
    return id ? (this.folk?.all.find((r) => r.id === id)?.actor ?? null) : (this.people.get(key) ?? null);
  }
  /** Where to find them: also at night, when they are asleep behind their door. */
  private spot(key: string): Point | null {
    const a = this.who(key);
    if (a) return a;
    const id = this.lives.get(key);
    return this.folk?.all.find((r) => r.id === id)?.home ?? null;
  }
  private wants(key: string): boolean {
    const [role, id] = [key.slice(0, key.indexOf('-')), key.slice(key.indexOf('-') + 1)];
    const q = byId.get(id)!;
    const s = this.on(q);
    return role === 'giver' ? this.open(q) || (!!s && q.kind !== 'letter') || !!s : s?.s === 'on';
  }
  private free(p: Point): Point {
    const q = { ...p };
    this.s.world.map.collide(q, 0.32);
    return q;
  }

  /** The face in the talk box. */
  private face(key: string, g: Giver): string {
    return this.who(key)?.figure ?? faceOf(this.area, g);
  }
  private *say(lines: Line[], name: string, a: Actor | null): Script {
    if (a) this.folk?.hold(a, 20);
    yield* this.s.tell(lines, name);
    if (a) this.folk?.hold(a, 1);
  }
  private meet(q: Task): void {
    const { s } = this;
    const key = `giver-${q.id}`;
    const who = this.face(key, q.giver);
    const a = this.who(key);
    const on = this.on(q);
    // Somebody has used up what they had gathered
    if (on?.s === 'found' && q.needs && Object.entries(q.needs).some(([id, n]) => s.world.hero.pack.count(id) < n)) on.s = 'on';
    if (on?.s === 'found') {
      s.meanwhile((function* (this: Errands): Script {
        yield* this.say(q.done.map((text): Line => ({ who, text, mood: 'warm' })), q.giver.name, a);
        this.pay(q);
      }).call(this));
      return;
    }
    if (on) {
      s.meanwhile(this.say([{ who, text: q.wait, mood: 'calm' }], q.giver.name, a));
      return;
    }
    if (!this.open(q)) {
      s.meanwhile(this.say([{ who, text: t('task.thanks'), mood: 'warm' }], q.giver.name, a));
      return;
    }
    s.meanwhile((function* (this: Errands): Script {
      s.flags.taskYes = 0;
      const last = q.ask.length - 1;
      yield* this.say(q.ask.map((text, i): Line => ({ who, text, mood: i ? 'calm' : 'sad', ...(i === last ? { choices: [{ text: q.yes, set: { taskYes: 1 } }, { text: q.no }] } : {}) })), q.giver.name, a);
      const yes = !!s.flags.taskYes;
      delete s.flags.taskYes;
      if (yes) this.take(q);
    }).call(this));
  }
  private take(q: Task): void {
    this.state.tasks[q.id] = { s: 'on', day: this.now(), n: 0 };
    this.state.keep(this.s.flags);
    if (q.kind === 'letter') this.s.world.hero.pack.give(q.what!);
    this.s.screen.news(q.title, goalOf(q, this.on(q)!));
    this.begin(q);
    this.keep();
  }
  /** Somebody gets what was sent to them. */
  private bring(q: Task): void {
    const g = q.target!;
    const key = `target-${q.id}`;
    const { s } = this;
    if (this.on(q)?.s !== 'on') return;
    const who = this.face(key, g);
    s.meanwhile((function* (this: Errands): Script {
      s.world.hero.pack.spend(q.what!);
      yield* this.say(q.done.map((text): Line => ({ who, text, mood: 'warm' })), g.name, this.who(key));
      this.pay(q);
    }).call(this));
  }
  private pay(q: Task): void {
    const { world: w, screen, flags } = this.s;
    const h = w.hero;
    const R = q.reward;
    if ((q.kind === 'fetch' || q.kind === 'herbs') && q.what) h.pack.spend(q.what, q.n ?? 1);
    for (const [id, n] of Object.entries(q.needs ?? {})) h.pack.spend(id, n);
    const a = this.helpers.get(q.id);
    if (a) {
      // Home again: whoever was lost stays where they belong
      a.brain = new Bystander({ x: a.x, y: a.y }, Math.PI / 2);
      this.helpers.delete(q.id);
    }
    h.coins += R.coins;
    w.emit({ type: 'words', text: `+${R.coins}`, x: h.x, y: h.y - 1.2, tone: 'gold' });
    for (const [id, n] of Object.entries(R.goods ?? {})) h.pack.give(id, n);
    let prize = '';
    if (R.gear) {
      const tier = ['common', 'fine', 'masterwork', 'legendary'].indexOf(R.gear);
      const g = finds(w, this.threats.level(1), tier);
      if (g) {
        prize = g.name;
        if (h.pack.full) w.drops.push({ kind: 'gear', gear: g, x: h.x, y: h.y + 0.8, z: 0.5, px: h.x, py: h.y, pz: 0.5, vx: 0, vy: 0, vz: 2, age: 0 });
        else h.pack.store(g.id, true);
      }
    }
    h.learn(w, R.xp);
    this.state.tasks[q.id] = { s: 'done', day: this.now(), n: 0 };
    flags.tasksDone = Number(flags.tasksDone ?? 0) + 1;
    const things = [t('task.coins', { n: R.coins }), t('task.xp', { n: R.xp }), ...Object.entries(R.goods ?? {}).map(([id, n]) => (id === 'potion' ? t('task.potions', { n }) : `${n} x ${goods.get(id)?.name ?? id}`)), ...(prize ? [prize] : [])];
    screen.news(t('task.finished', { what: q.title }), things.join(', '), false, true);
    this.keep();
  }

  // ---- What has to be done ----
  private begin(q: Task): void {
    const where = q.where ?? q.area;
    if (where !== this.area || !q.to) return;
    const { world: w } = this.s;
    const p = { x: q.to[0], y: q.to[1] };
    const drop = (id: string, x: number, y: number): void => void w.drops.push({ kind: 'good', gear: null, good: id, n: 1, x, y, z: 0, px: x, py: y, pz: 0, vx: 0, vy: 0, vz: 0, age: 1 });
    if (q.kind === 'fetch' || (q.kind === 'repair' && !w.hero.pack.count(q.what!))) {
      if (!w.hero.pack.count(q.what!)) {
        const f = this.free(p);
        drop(q.what!, f.x, f.y);
      }
    }
    if (q.kind === 'herbs') this.sprout(q);
    if (q.kind === 'animal' || q.kind === 'child') {
      const f = this.free(p);
      const child = q.kind === 'child';
      const a = child ? w.join(q.what!, '', 'folk', f.x, f.y, 60) : w.enter(new Actor('folk', q.what!, q.what!, q.what!, 60, KINDS[q.what!]?.radius ?? 0.3), f.x, f.y);
      a.brain = new Bystander(f, 1.2);
      if (child) a.r = 0.24;
      this.helpers.set(q.id, a);
    }
    if (q.kind === 'repair') {
      const at = this.free({ x: q.at![0], y: q.at![1] });
      const cart = w.join('cart', '', 'folk', at.x, at.y, 99);
      cart.untouchable = cart.ghost = true;
      this.helpers.set(q.id, cart);
      const use = { x: at.x, y: at.y + 0.6, r: 2.2, label: 'use.mendCart', hold: 1.8, act: (): void => {
        if (!w.hero.pack.spend(q.what!)) return w.emit({ type: 'note', key: 'note.needWheel' });
        w.uses = w.uses.filter((u) => u !== use);
        w.emit({ type: 'dust', x: at.x, y: at.y });
        this.found(q);
      } };
      w.uses.push(use);
    }
    if (q.kind === 'chest') {
      const f = this.free(p);
      this.helpers.set(q.id, this.threats.chest(`task-${q.id}`, f, 1, true, () => this.found(q)));
    }
    if (q.kind === 'camp') this.threats.refill(q.what!);
    if (q.kind === 'hunt') this.pack(q);
    if (q.kind === 'escort') this.escort(q);
  }
  /** Herbs grow in small groups. They are only seen at night if the task says so. */
  private sprout(q: Task): void {
    const { world: w } = this.s;
    const need = (q.n ?? 1) - w.hero.pack.count(q.what!);
    for (let i = 0, made = 0; made < need + 3 && i < 90; i++) {
      const a = hash2(i, q.id.length, 5) * 6.283;
      const r = Math.sqrt(hash2(i, q.id.length, 6)) * (q.r ?? 8);
      const p = { x: q.to![0] + Math.cos(a) * r, y: q.to![1] + Math.sin(a) * r };
      if (w.map.blocks(p.x, p.y) || w.map.collide({ ...p }, 0.4)) continue;
      made++;
      w.items.push({ x: p.x, y: p.y, r: 1, act: () => {
        if (!this.on(q)) return;
        if (q.night && !(w.day < 0.24 || w.day > 0.79)) {
          w.emit({ type: 'note', key: 'note.onlyNight' });
          w.items.push({ x: p.x, y: p.y, r: -1, act: () => undefined });
          this.later.push({ q, p });
          return;
        }
        w.hero.pack.give(q.what!);
        w.emit({ type: 'take', kind: 'good', gear: null, worn: false, better: false, coins: 0, good: q.what!, n: 1 });
      } });
    }
  }
  /** Moonwort that was touched by day. It is there again when it is dark. */
  private later: { q: Task; p: Point }[] = [];
  /** The animals of a hunt, if they are not there already. */
  private pack(q: Task): void {
    const p = this.threats.area.packs?.find((x) => x.kinds[q.what!] && Math.hypot(x.at[0] - q.to![0], x.at[1] - q.to![1]) < 14);
    if (p) this.threats.refill(p.id);
  }
  private escort(q: Task): void {
    const { world: w, screen } = this.s;
    const key = `giver-${q.id}`;
    const from = this.spot(key) ?? w.hero;
    // Their own body stays at home: a second one goes on the journey
    const figure = this.face(key, q.giver);
    const start = this.free({ x: from.x, y: from.y + 0.6 });
    const a = w.join(figure, '', 'folk', start.x, start.y, 90);
    const grid = this.folk?.grid ?? new Grid(w.map);
    const way = grid.path(a, { x: q.to![0], y: q.to![1] });
    const long = way.length;
    let sprung = false;
    const brain = new Ahead(way, () => this.found(q));
    a.brain = brain;
    this.helpers.set(q.id, a);
    this.s.meanwhile((function* (this: Errands): Script {
      while (this.on(q)?.s === 'on' && !a.gone) {
        if (!sprung && brain.way.length < long * 0.45 && Math.hypot(w.hero.x - a.x, w.hero.y - a.y) < 10) {
          sprung = true;
          a.say(t('task.scream'), 2.4);
          screen.alarm('right');
          for (const [kind, n] of Object.entries(q.foes ?? {})) for (let k = 0; k < n; k++) {
            const p = w.spotNear(a, 6, 9, 0.4);
            const f = w.spawn(kind, p.x, p.y, { level: this.threats.level() });
            f.alert = true;
          }
        }
        yield;
      }
    }).call(this));
  }

  tick(): void {
    const { world: w } = this.s;
    // Wolves are counted when they fall, wherever it happens
    for (const e of w.events) if (e.type === 'death') for (const q of TASKS) {
      const s = this.on(q);
      if (q.kind !== 'hunt' || s?.s !== 'on' || q.what !== e.actor.kind || (q.where ?? q.area) !== this.area) continue;
      s.n++;
      if (s.n >= (q.n ?? 1)) this.found(q);
      else this.state.keep(this.s.flags);
    }
    if ((this.wait -= TICK) > 0) return;
    this.wait = 0.25;
    const h = w.hero;
    for (const q of TASKS) {
      const s = this.on(q);
      if (!s) continue;
      if (s.s === 'on' && (q.kind === 'fetch' || q.kind === 'herbs')) {
        s.n = h.pack.count(q.what!);
        if (s.n >= (q.n ?? 1)) this.found(q);
      }
      if (s.s === 'on' && q.needs) {
        const have = Object.entries(q.needs).map(([id, n]) => [Math.min(n, h.pack.count(id)), n] as const);
        s.n = have.reduce((n, [k]) => n + k, 0);
        if (have.every(([k, n]) => k >= n)) this.found(q);
      }
      const a = this.helpers.get(q.id);
      if (a && s.s === 'on' && (q.kind === 'animal' || q.kind === 'child') && Math.hypot(h.x - a.x, h.y - a.y) < 2.6) {
        a.brain = q.kind === 'child' ? new Tail('run', 'run', 4.4) : new Tail('walk', KINDS[q.what!]?.flies ? 'walk' : 'run', 4.6);
        if (q.kind === 'child') a.say(t('task.child'), 2.4);
        this.found(q);
      }
    }
    if (this.later.length && (w.day < 0.24 || w.day > 0.79)) {
      const list = this.later;
      this.later = [];
      for (const { q, p } of list) w.items.push({ x: p.x, y: p.y, r: 1, act: () => void (this.on(q) && w.hero.pack.give(q.what!)) });
    }
    this.sign();
  }
  /** Signs over heads and places, for the ground, the small map and the large one. */
  private sign(): void {
    const { world: w } = this.s;
    const old = new Set(this.marks);
    const marks: World['marks'] = [];
    for (const q of TASKS) {
      const s = this.on(q);
      const giver = q.area === this.area ? this.spot(`giver-${q.id}`) : null;
      if (giver && !s && this.open(q)) marks.push({ x: giver.x, y: giver.y, kind: 'quest', name: q.title });
      if (giver && s?.s === 'found' && q.kind !== 'letter') marks.push({ x: giver.x, y: giver.y, kind: 'questEnd', name: q.title });
      if (s?.s !== 'on') continue;
      if (q.target?.area === this.area) {
        const p = this.spot(`target-${q.id}`);
        if (p) marks.push({ x: p.x, y: p.y, kind: 'questEnd', name: q.title });
      }
      if ((q.where ?? q.area) !== this.area || !q.to) continue;
      const at = q.kind === 'repair' && w.hero.pack.count(q.what!) ? q.at! : q.kind === 'escort' ? null : q.to;
      const a = q.kind === 'escort' ? this.helpers.get(q.id) : null;
      if (a) marks.push({ x: a.x, y: a.y, kind: 'questHere', name: q.title });
      if (at) marks.push({ x: at[0]!, y: at[1]!, kind: 'questHere', name: q.title, r: q.r ?? (q.kind === 'chest' || q.kind === 'child' ? 7 : 0) });
    }
    this.marks = marks;
    w.marks = [...w.marks.filter((m) => !old.has(m)), ...marks];
  }
  /** The place of the task the player is after, for the arrow. */
  target(id: string): Point | null {
    const q = byId.get(id);
    const s = q && this.on(q);
    if (!q || !s) return null;
    return this.marks.find((m) => m.name === q.title) ?? null;
  }
}

/** Every task under way or finished, for the journal. */
export function journalOf(state: OpenState): { id: string; title: string; text: string; area: string; who: string; done: boolean; reward: string }[] {
  return TASKS.filter((q) => state.tasks[q.id]).map((q) => {
    const s = state.tasks[q.id]!;
    const R = q.reward;
    return {
      id: q.id, title: q.title, area: s.s === 'found' && q.kind !== 'letter' ? q.area : (q.target?.area ?? q.where ?? q.area), who: q.giver.name, done: s.s === 'done', text: s.s === 'done' ? t('task.over') : goalOf(q, s),
      reward: [t('task.coins', { n: R.coins }), t('task.xp', { n: R.xp }), ...Object.entries(R.goods ?? {}).map(([id, n]) => (id === 'potion' ? t('task.potions', { n }) : `${n} x ${goods.get(id)?.name ?? id}`)), ...(R.gear ? [t(`task.gear.${R.gear}`)] : [])].join(', '),
    };
  });
}
