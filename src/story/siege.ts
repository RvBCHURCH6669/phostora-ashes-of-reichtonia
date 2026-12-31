import { siege as D } from '../core/siegeData';
import type { World } from '../combat/world';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { t } from '../core/strings';
import type { Tough } from '../combat/world';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import type { Mark } from '../combat/world';
import { clansman, fighter } from './clans';
import { Flow } from '../world/flow';
import type { Script, Story } from './story';

// The siege of Midstad. Every night goes the same way, so nobody ever has to wonder what to do: kill what comes over the
// wall, do one of three small things for the others, and when too few are left, cover the retreat to the next ring.

export interface Watch {
  /** How many defenders this part of the wall has, and at how many the horn calls everybody back. */
  defenders: number;
  least: number;
  /** How many of them are lost every minute, while nobody helps. */
  wear: number;
  /** Where they stand: x, y and the way they look, in degrees. */
  posts: Point[];
  face: number;
  /** Where the next ones come from. */
  reserve: Point;
  /** Up on a wall. */
  high?: boolean;
}
const HARD = { story: 0.7, normal: 1, grim: 1.35 } as const;

/** The people who hold one part of the city for one night, and the bar that says how many are left. */
export class Siege {
  left: number;
  readonly most: number;
  /** Seconds for which the last bit of help still counts. */
  helped = 0;
  /** How often the hero has helped, for the reward in the morning. */
  deeds = 0;
  /** Nothing is counted any more: the night is over, or the retreat has begun. */
  over = false;
  readonly line: { a: Actor; post: Point; who: string; back: number }[] = [];
  /** Nobody gets through this night alone, but nobody loses it in the first minute either. */
  private age = 0;

  constructor(private readonly s: Story, readonly N: Watch, extra = 0) {
    this.most = this.left = N.defenders + extra;
    const many = Math.max(4, Math.round(N.posts.length * { low: 0.6, medium: 0.8, high: 1 }[settings.quality]));
    for (let i = 0; i < many; i++) {
      const post = N.posts[Math.floor((i * N.posts.length) / many)]!;
      this.line.push({ a: this.step(clansman(i), post, post), post, who: clansman(i), back: 0 });
    }
  }
  private step(who: string, at: Point, post: Point): Actor {
    const { world: w } = this.s;
    const a = fighter(w, who, at.x, at.y, this.N.face, 4.5);
    (a.brain as { post?: Point }).post = post;
    if (this.N.high) w.lift(a);
    return a;
  }
  get foes(): number {
    return this.s.world.hunters.length;
  }
  get spent(): boolean {
    return this.left <= this.N.least;
  }
  /** Something was done for the others. */
  help(seconds: number, saved = 0): void {
    const { world: w } = this.s;
    this.helped = Math.max(this.helped, 0) + seconds;
    this.left = Math.min(this.most, this.left + saved);
    this.deeds++;
    w.hero.coins += D.deed.coins;
    w.hero.learn(w, D.deed.xp);
    w.emit({ type: 'words', text: t('siege.helped'), x: w.hero.x, y: w.hero.y, tone: 'gold' });
  }
  lose(n: number): void {
    this.left = Math.max(1, this.left - n);
  }

  tick(): void {
    const { s, N } = this;
    const { world: w } = s;
    if (this.over || w.scene) return this.show();
    this.age += TICK;
    this.helped -= TICK;
    const press = Math.min(1.6, 0.4 + this.foes / 12);
    this.lose((N.wear / 60) * TICK * press * (this.helped > 0 ? D.deed.wear : 1) * HARD[settings.difficulty]);
    if (this.age < 30) this.left = Math.max(this.left, this.most * 0.7);
    for (const p of this.line) {
      if (p.a.alive && !p.a.gone) continue;
      if (p.back === 0) {
        this.lose(1);
        p.back = D.refill;
      }
      if ((p.back -= TICK) > 0 || this.left < this.line.length) continue;
      p.back = 0;
      p.a = this.step(p.who, { x: N.reserve.x + w.rng.range(-0.8, 0.8), y: N.reserve.y + w.rng.range(-0.5, 0.5) }, p.post);
    }
    this.show();
  }
  show(): void {
    const n = Math.max(1, Math.round(this.left));
    this.s.gauges = [{ id: 'defenders', label: t('gauge.defenders'), share: Math.max(0, (this.left - this.N.least * 0.5) / (this.most - this.N.least * 0.5)), tone: 'life', text: String(n) }, ...this.s.gauges.filter((g) => g.id !== 'defenders')];
  }
  hide(): void {
    this.s.gauges = this.s.gauges.filter((g) => g.id !== 'defenders');
  }
  /** Runs along with the night, whatever else happens. */
  *run(): Script {
    while (true) {
      this.tick();
      yield;
    }
  }
}

/** A sign over something to do. */
export function sign(s: Story, x: number, y: number): { gone: () => void; at: Mark } {
  const at: Mark = { x, y, kind: 'task' };
  s.world.marks.push(at);
  return { at, gone: () => void (s.world.marks = s.world.marks.filter((m) => m !== at)) };
}

/** Task 1: a bundle of arrows has to go to the archers. Every bundle is a volley, right away. */
export function* arrows(s: Story, g: Siege, from: Point, to: Point, wait = 14): Script {
  const { world: w } = s;
  const h = w.hero;
  yield* s.wait(wait);
  while (!g.over) {
    const goal = s.goal;
    let step = 0;
    let m = sign(s, from.x, from.y);
    let use = s.offer(from.x, from.y, 1.8, 'use.arrows', () => (step = 1));
    yield* s.until(() => step > 0 || g.over);
    use.stop();
    m.gone();
    if (g.over) return;
    h.load = 'arrows';
    s.aim('goal.arrows');
    m = sign(s, to.x, to.y);
    w.beacon = to;
    use = s.offer(to.x, to.y, 2.1, 'use.hand', () => (step = 2));
    yield* s.until(() => step > 1 || g.over || !h.alive);
    use.stop();
    m.gone();
    w.beacon = null;
    h.load = '';
    if (s.goal === t('goal.arrows')) s.goal = goal;
    if (step < 2) return;
    g.help(D.deed.seconds);
    yield* volley(s, to);
    yield* s.wait(D.deed.again);
  }
}
/** Thirty arrows at once, on whoever stands closest together. */
export function* volley(s: Story, from: Point): Script {
  const { world: w } = s;
  const foes = w.foes().filter((a) => !a.boss && Math.hypot(a.x - from.x, a.y - from.y) < 26);
  const mid = foes.length ? w.rng.pick(foes) : null;
  if (!mid) return;
  const list = foes.sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y)).slice(0, 9);
  for (let i = 0; i < 24; i++) {
    const to = list[i % list.length]!;
    const [x, y] = [to.x + w.rng.range(-0.8, 0.8), to.y + w.rng.range(-0.6, 0.6)];
    w.emit({ type: 'toss', x: from.x + w.rng.range(-2, 2), y: from.y, z: 1.6 + w.hero.z, tx: x, ty: y, tz: to.z + 0.4, time: 0.6, what: 'arrow' });
    if (i % 3 === 0) yield* s.wait(0.05);
  }
  yield* s.wait(0.4);
  for (const a of list) if (a.alive) w.strike(a, { amount: D.deed.volley, x: from.x, y: from.y, knock: 2, by: null });
}

/** Task 2: somebody lies there and has to be dragged to the healers. */
export function* wounded(s: Story, g: Siege, spots: Point[], healer: Point, wait = 26): Script {
  const { world: w } = s;
  const h = w.hero;
  let n = 0;
  yield* s.wait(wait);
  while (!g.over) {
    const at = spots[n++ % spots.length]!;
    const a = w.join('wounded', '', 'folk', at.x, at.y, 60);
    a.brain = null;
    a.ghost = true;
    a.play('death');
    a.clipT = 9;
    if (g.N.high) w.lift(a);
    a.say(D.cries[n % D.cries.length], 3.4);
    let held = false;
    let m = sign(s, at.x, at.y);
    const use = { x: at.x, y: at.y, r: 1.7, label: 'use.drag', on: a, hold: 0.8, act: () => void (held = true) };
    w.uses.push(use);
    yield* s.until(() => held || g.over);
    w.uses = w.uses.filter((u) => u !== use);
    m.gone();
    if (g.over) return;
    const goal = s.goal;
    s.aim('goal.drag');
    h.load = 'wounded';
    m = sign(s, healer.x, healer.y);
    w.beacon = healer;
    yield* s.until(() => {
      // Dragged along behind, heels in the dust
      const dx = a.x - h.x;
      const dy = a.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.95) [a.x, a.y] = [h.x + (dx / d) * 0.95, h.y + (dy / d) * 0.95];
      a.z = h.z;
      return Math.hypot(h.x - healer.x, h.y - healer.y) < 2 || g.over || !h.alive;
    });
    m.gone();
    w.beacon = null;
    h.load = '';
    if (s.goal === t('goal.drag')) s.goal = goal;
    if (!g.over && h.alive) {
      g.help(D.deed.seconds * 0.6, D.deed.saved);
      a.say(t('siege.thanks'), 2.4);
    }
    yield* s.wait(6);
    a.gone = true;
    yield* s.wait(D.deed.again);
  }
}

/** Task 3: a gate that somebody outside wants open. Holding the bar together buys time. */
export function* bar(s: Story, g: Siege, at: Point, strong: { now: number }): Script {
  const { world: w } = s;
  while (!g.over && strong.now > 0) {
    yield* s.until(() => strong.now < 0.72 || g.over);
    if (g.over) return;
    let done = false;
    const m = sign(s, at.x, at.y);
    const use = { x: at.x, y: at.y, r: 2.4, label: 'use.bar', hold: 2.2, act: () => void (done = true) };
    w.uses.push(use);
    yield* s.until(() => done || g.over || strong.now <= 0);
    w.uses = w.uses.filter((u) => u !== use);
    m.gone();
    if (!done) return;
    strong.now = Math.min(1, strong.now + D.gate.barred);
    g.help(D.deed.seconds * 0.5);
    s.shake(2);
    yield* s.wait(9);
  }
}

/** Sends them in, a few at a time, from places nobody is standing on. */
export function* send(s: Story, from: readonly Point[], spawn: Record<string, number | undefined>, every: number, make?: (a: Actor, at: Point) => void, more: Tough = {}): Script {
  const { world: w } = s;
  const list = Object.entries(spawn).flatMap(([kind, n]) => Array.from({ length: Math.max(1, Math.round((n ?? 0) * w.load * HARD[settings.difficulty] ** 0.6)) }, () => kind)).sort(() => w.rng.next() - 0.5);
  for (const [i, kind] of list.entries()) {
    const at = from[i % from.length]!;
    const a = w.spawn(kind, at.x + w.rng.range(-0.9, 0.9), at.y + w.rng.range(-0.5, 0.5), more);
    a.alert = true;
    if (w.rng.chance(D.bold)) a.lured = { to: w.hero, left: 30 };
    make?.(a, at);
    yield* s.wait(every);
  }
}

/**
 * The horn: everybody falls back through one gate, and the hero is the last one. `way` leads the others there, `gate` is
 * where the hero stands until they are through, and `through` is where the next ring begins.
 */
/** Whether somebody could walk there in a straight line: no wall in between, and no edge to fall off. */
function plain(w: World, a: Point & { z: number }, b: Point): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  let z = a.z;
  for (let k = 0.4; k < d; k += 0.4) {
    const [x, y] = [a.x + ((b.x - a.x) * k) / d, a.y + ((b.y - a.y) * k) / d];
    const next = w.map.rise(x, y, z);
    if (Math.abs(next - z) > 0.6 || w.map.collide(Object.assign({ x, y }, { z: next }), 0.42)) return false;
    z = next;
  }
  return true;
}
/** Leads the arrow down the stairs and through the streets: always a few steps ahead, never through a wall. */
export function along(w: World, way: Point[]): () => Point {
  const h = w.hero;
  const flow = new Flow(w.map, 70);
  const far = (p: Point): number => Math.hypot(p.x - h.x, p.y - h.y);
  let i = 0;
  let now = way[0]!;
  let look = 0;
  return () => {
    if (--look > 0) return now;
    look = 10;
    // Up on a wall it may also lead back: whoever has run past the stairs has to turn round
    const high = h.z > 0.6;
    for (let k = way.length - 1; k > (high ? -1 : i); k--) if (far(way[k]!) < 16 && plain(w, h, way[k]!)) {
      i = k;
      break;
    }
    if (!high && i < way.length - 1 && far(way[i]!) < 1.6) i++;
    now = way[i]!;
    if (high) return now;
    flow.aim(now, w.time);
    return (now = far(now) > 6 ? (flow.ahead(h, 6) ?? now) : now);
  };
}

export function* retreat(s: Story, g: Siege, R: { way: Point[]; gate: Point; through: Point; from: Point[]; spawn: Record<string, number | undefined>; say?: [Actor, string] }): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  g.over = true;
  h.load = '';
  w.beacon = null;
  w.marks = [];
  s.quiet();
  s.alarm({ x: h.x, y: h.y + 9 });
  screen.news(t('siege.retreat'), t('siege.retreat.line'), true);
  s.shake(4);
  R.say?.[0].say(R.say[1], 3.4);
  s.aim('goal.cover');
  const men = g.line.filter((p) => p.a.alive && !p.a.gone).map((p) => p.a);
  let through = 0;
  const all = men.length;
  const count = (): void => void (s.tally = [{ label: t('tally.through', { of: all }), n: through, tone: 'good' }]);
  count();
  for (const [i, a] of men.entries()) s.meanwhile((function* (): Script {
    yield* s.wait(i * 0.7);
    a.team = 'folk';
    a.ghost = true;
    if (!a.alive) return;
    yield* s.lead(a, R.way.map((p) => ({ x: p.x + w.rng.range(-1, 1), y: p.y })), w.rng.range(3.7, 4.4));
    if (a.alive) through++;
    count();
    a.gone = true;
  })());
  const hold = sign(s, R.gate.x, R.gate.y);
  w.beacon = R.gate;
  s.meanwhile(send(s, R.from, R.spawn, 0.7));
  let left = D.cover;
  yield* s.until(() => (through >= men.filter((a) => a.alive).length && left < D.cover - 9) || (left -= TICK) < 0);
  hold.gone();
  s.aim('goal.through');
  const next = along(w, [...R.way.filter((p) => p.y > R.through.y + 3), R.through]);
  R.say?.[0].say(D.last[w.rng.int(0, D.last.length - 1)], 3);
  let patience = 40;
  yield* s.until(() => {
    w.beacon = next();
    return s.near(R.through.x, R.through.y, 2.6) || (patience -= TICK) < 0;
  });
  w.beacon = null;
  s.tally = [];
  s.aim('');
  g.hide();
}

/** The end of a night: black, a few words, and what it was worth. */
export function* morning(s: Story, g: Siege | null, key: string, coins: number): Script {
  const { world: w, screen, flags } = s;
  w.scene = true;
  w.hero.load = '';
  screen.film(true);
  screen.heart(0);
  screen.black('');
  yield* s.wait(1.4);
  screen.music('flask');
  screen.black(t(key, { n: g ? Math.max(1, Math.round(g.left)) : 0 }));
  yield* s.wait(5.4);
  w.hero.coins += coins + (g ? g.deeds * 10 : 0);
  if (g) flags.held = Number(flags.held ?? 0) + Math.round((g.left / g.most) * 10);
}

/** On to another day. `night` is how many nights the city has seen by then. */
export function* onward(s: Story, place: string, night: number, area = 'midstad', film = false): Script {
  s.flags.siege = night;
  s.screen.go(area, place, film);
  yield* s.wait(99);
}

/** Somebody with something to say. */
export function stand(s: Story, id: string, who: string, x: number, y: number, face = Math.PI / 2, once = false): Actor {
  const a = s.world.join(who, '', 'folk', x, y, 60, new Bystander({ x, y }, face));
  a.angle = face;
  a.z = s.world.map.rise(x, y);
  if (id) once ? s.once(a, id) : s.chat(a, id);
  return a;
}
