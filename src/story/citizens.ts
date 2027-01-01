import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { story } from '../core/storyData';
import type { World } from '../combat/world';
import type { Actor } from '../entities/actor';
import { Bystander, Chatter, Stroller } from '../entities/allies';
import type { City, Scene } from '../world/city';
import { inSight } from './follow';
import type { Script, Story } from './story';

const M = story.midstad;
const SOUTH = Math.PI / 2;
/** Who walks about in which ring. */
const RINGS: Record<string, string[]> = {
  outer: ['mid_drover', 'mid_lass', 'mid_porter', 'mid_tam', 'mid_weaver', 'mid_old', 'highlander_calm', 'highlander_calm_f', 'mid_fishwife', 'mid_boy', 'mid_dwarf'],
  old: ['mid_clerk', 'mid_weaver', 'mid_fishwife', 'mid_porter', 'mid_widow', 'mid_monk', 'mid_tam', 'mid_girl', 'mid_dwarf', 'mid_sundarian', 'highlander_calm', 'mid_old'],
  inner: ['mid_lady', 'mid_clerk', 'mid_monk', 'mid_widow', 'mid_silva', 'mid_lass', 'mid_sundarian', 'mid_girl', 'highlander_calm_f', 'mid_nurse'],
  palace: ['highlander_calm', 'highlander_calm_f', 'mid_clerk'],
};
export const MIDFOLK: string[] = [...new Set([...Object.values(RINGS).flat(), 'mid_smith', 'mid_sergeant', 'mid_wean', 'mid_nurse', 'piper', 'wounded', 'farm_woman', 'farm_elder', 'citizen_b', 'citizen_c'])];
/** Those who walk the walls. In a city at war they carry their weapons. */
export const WATCH = ['highlander_b', 'highlander_bow', 'highlander_a', 'highlander_f'];

/** Walks up and down on top of a wall, and stops now and then to look out. */
function patrol(s: Story, city: City, way: readonly Point[], who: string): Actor {
  const { world: w } = s;
  const at = w.rng.int(0, way.length - 2);
  const a = w.join(who, '', 'folk', way[at]!.x, way[at]!.y, 90);
  a.z = city.fort.rise(a.x, a.y, 9);
  a.brain = new Stroller(way, at, w.rng.range(1.1, 1.5), [1.5, 6]);
  // Up there nobody has to make room
  a.ghost = true;
  return a;
}

/** Who plays which part when people work. Every city has its own. */
export interface Troupe {
  drill: string[];
  sergeant: string;
  orders: readonly string[];
  children: string[];
  player: string;
  listeners: string[];
  gardener: string[];
}
const HERE: Troupe = { drill: ['highlander_a', 'highlander_f', 'highlander_b'], sergeant: 'mid_sergeant', orders: M.drill, children: ['mid_boy', 'mid_girl', 'mid_wean'], player: 'piper', listeners: ['mid_old', 'mid_lass', 'mid_wean'], gardener: ['mid_monk', 'mid_lass'] };
/** One place where people work. They are only there while somebody is near enough to see them. */
export class Work {
  private people: Actor[] = [];
  private on = false;
  private clock = 0;
  constructor(private readonly s: Story, readonly at: Scene, private readonly who: Troupe = HERE) {}

  private add(who: string, x: number, y: number, a: number, brain: Actor['brain'] = null, clip = 'idle', speed = 1): Actor {
    const { world: w } = this.s;
    const p = w.join(who, '', 'folk', x, y, 60, brain);
    p.brain = brain;
    p.angle = a;
    p.z = this.s.world.map.rise(x, y);
    p.play(clip, speed);
    this.people.push(p);
    return p;
  }

  private begin(): void {
    const { x, y, a, kind } = this.at;
    const { rng } = this.s.world;
    const look = (px: number, py: number): number => Math.atan2(y - py, x - px);
    switch (kind) {
      case 'drill':
        for (let i = 0; i < 6; i++) this.add(this.who.drill[i % 3]!, x - Math.cos(a) * 1.4 + (i % 3) * 1.5 - 1.5, y + (i < 3 ? -1.1 : 1.2), a);
        this.add(this.who.sergeant, x + Math.cos(a) * 4.2, y, a + Math.PI);
        return;
      case 'sentry':
        for (const e of [-1, 1]) this.add(e < 0 ? 'highlander_a' : 'highlander_f', x + e * 3.1, y, a);
        return;
      case 'forge':
        this.add('mid_smith', x, y, a);
        if (rng.chance(0.4)) this.add('mid_boy', x - 1.6, y + 0.9, 0, new Bystander({ x: x - 1.6, y: y + 0.9 }, -0.4));
        return;
      case 'heal':
        for (let i = 0; i < 3; i++) {
          const p = this.add('wounded', x - 2.4 + i * 2.4, y + 0.4, 0, null, 'death');
          p.clipT = 9;
          p.z = 0;
        }
        this.add('mid_nurse', x - 1.5, y + 1.1, Math.PI, null, 'pray', 0.7);
        this.add('mid_nurse', x + 3.3, y + 0.9, Math.PI, new Chatter({ x: x + 3.3, y: y + 0.9 }, Math.PI, 0, 2));
        return;
      case 'camp':
        for (const [i, who] of ['citizen_b', 'farm_elder', 'mid_wean', 'farm_woman', 'citizen_c', 'mid_old'].entries()) {
          const q = (i / 6) * Math.PI * 2 + 0.4;
          const [px, py] = [x - 5 + (i > 2 ? 9.4 : 0) + Math.cos(q) * 1.6, y + Math.sin(q) * 1.2];
          this.add(who, px, py, look(px, py), new Bystander({ x: px, y: py }, Math.atan2(y - py, x - 5 + (i > 2 ? 9.4 : 0) - px)));
        }
        return;
      case 'market':
        for (let i = 0; i < 4; i++) {
          const px = x + (i - 1.5) * 4;
          this.add(['mid_fishwife', 'mid_weaver', 'mid_sundarian', 'mid_drover'][i]!, px + 1.3, y - 2.2, SOUTH, new Chatter({ x: px + 1.3, y: y - 2.2 }, SOUTH, 0, 2));
          this.add(rng.pick(['mid_lass', 'mid_tam', 'mid_widow', 'mid_porter', 'highlander_calm']), px + 1, y - 1.1, -SOUTH, new Bystander({ x: px + 1, y: y - 1.1 }, -SOUTH));
        }
        return;
      case 'play': {
        const way = [{ x: x - 2, y: y - 1 }, { x: x + 2, y: y - 1.2 }, { x: x + 2.4, y: y + 1.2 }, { x: x - 1.8, y: y + 1.4 }, { x: x - 2, y: y - 1 }];
        for (const [i, who] of this.who.children.entries()) this.add(who, way[i]!.x, way[i]!.y, 0);
        return;
      }
      case 'pipe':
        this.add(this.who.player, x, y, SOUTH, null, 'talk', 0.7);
        for (const [i, who] of this.who.listeners.entries()) this.add(who, x + (i - 1) * 1.3, y + 1.9, -SOUTH, new Bystander({ x: x + (i - 1) * 1.3, y: y + 1.9 }, -SOUTH));
        return;
      case 'garden':
        // On their knees in the flower beds
        for (const [i, who] of this.who.gardener.entries()) this.add(who, x + i * 2.2, y, i ? Math.PI : 0, null, 'pray', 0.5);
        return;
      case 'pray':
        this.add('mid_monk', x, y, a, null, 'pray', 0.6);
        this.add('mid_widow', x + 1.3, y + 0.4, a, new Bystander({ x: x + 1.3, y: y + 0.4 }, a));
        return;
      case 'tavern':
        for (const [i, who] of ['mid_tam', 'highlander_calm', 'mid_drover'].entries()) this.add(who, x + Math.cos(i * 2.1) * 0.9, y + 0.4 + Math.sin(i * 2.1) * 0.7, 0, new Chatter({ x: x + Math.cos(i * 2.1) * 0.9, y: y + 0.4 + Math.sin(i * 2.1) * 0.7 }, i * 2.1 + Math.PI, i, 3));
        return;
      default:
    }
  }

  tick(eye: Point): void {
    const far = Math.hypot(this.at.x - eye.x, this.at.y - eye.y);
    if (!this.on && far < 40) {
      this.on = true;
      this.begin();
    } else if (this.on && far > 52) {
      this.on = false;
      for (const p of this.people) p.gone = true;
      this.people = [];
    }
    if (!this.on || far > 34) return;
    const { world: w } = this.s;
    this.clock += TICK;
    const beat = this.clock % 1.6;
    const { kind, x, y } = this.at;
    if (kind === 'drill') {
      // On every shout one step, one blow
      const n = Math.floor(this.clock / 1.6);
      if (beat < TICK) {
        const boss = this.people[6];
        const line = n + Math.round(x);
        if (boss && !w.scene && line % 6 === 0 && far < 12) boss.say(this.who.orders[(line / 6) % this.who.orders.length]!, 2.2);
        for (const [i, p] of this.people.slice(0, 6).entries()) if ((n + (i < 3 ? 0 : 1)) % 3 !== 2) p.play('attack', 1, true);
      } else if (beat > 0.6 && beat < 0.6 + TICK) for (const p of this.people.slice(0, 6)) p.play('idle', 0.8);
    } else if (kind === 'forge') {
      const p = this.people[0];
      if (p && beat % 0.8 < TICK) p.play('attack', 1.1, true);
      if (p && beat % 0.8 > 0.2 && beat % 0.8 < 0.2 + TICK) w.emit({ type: 'block', actor: p, angle: p.angle, parry: false });
    } else if (kind === 'play') {
      this.people.forEach((p, i) => {
        const q = this.clock * 1.5 + i * 0.55;
        const to = { x: x + Math.cos(q) * 2.6, y: y + Math.sin(q) * 1.5 };
        p.angle = Math.atan2(to.y - p.y, to.x - p.x);
        p.wx = (to.x - p.x) * 5;
        p.wy = (to.y - p.y) * 5;
        p.play('walk', 1.7);
      });
    }
  }
}

export interface Life {
  /** More people than usual along these ways, for a film. */
  crowd(on: boolean): void;
}

/** Fills Midstad: guards on every wall, people at work, and a crowd that is always where the hero is. */
export function populate(s: Story, city: City, busy = true, words: readonly string[] = M.words): Life {
  const { world: w } = s;
  const { rng } = w;
  const Q = settings.quality;
  // ---- Up on the walls
  const guards = M.guards[Q];
  const ways = city.patrols.filter((p) => p.every((q) => city.fort.gap(q.x, q.y, true) < 0));
  for (let i = 0; i < guards; i++) patrol(s, city, ways[(i * 7) % ways.length]!, WATCH[i % WATCH.length]!);
  const works = busy ? city.scenes.map((x) => new Work(s, x)) : [];

  // ---- Down in the streets
  const crowd: Actor[] = [];
  const most = busy ? M.people[Q] : Math.round(M.people[Q] * 0.25);
  const streets = city.streets.filter((p) => p.length > 3);
  let bag: string[] = [];
  /** A place on some street between these two distances from the eye, and the way that leads through it. */
  const spot = (eye: Point, from: number, to: number): { way: Point[]; at: number } | null => {
    for (let n = 0; n < 24; n++) {
      const street = rng.pick(streets);
      const i = rng.int(0, street.length - 2);
      const p = street[i]!;
      const d = Math.hypot(p.x - eye.x, p.y - eye.y);
      if (d < from || d > to) continue;
      const a = Math.max(0, i - rng.int(2, 6));
      const b = Math.min(street.length, i + rng.int(3, 7));
      const side = rng.range(-1.3, 1.3);
      const way = street.slice(a, b).map((q, k, l) => {
        const [u, v] = [l[Math.max(0, k - 1)]!, l[Math.min(l.length - 1, k + 1)]!];
        const t = Math.atan2(v.y - u.y, v.x - u.x);
        return { x: q.x - Math.sin(t) * side, y: q.y + Math.cos(t) * side };
      });
      // Two people may meet in a street, but a dozen do not come out of nowhere side by side
      const here = way[Math.min(way.length - 2, i - a)]!;
      if (crowd.some((q) => Math.hypot(q.x - here.x, q.y - here.y) < 2.6)) continue;
      if (way.length > 2 && way.every((q) => !w.map.blocks(q.x, q.y))) return { way, at: Math.min(way.length - 2, i - a) };
    }
    return null;
  };
  const send = (eye: Point, from: number, to: number): void => {
    const t = spot(eye, from, to);
    if (!t) return;
    const p = t.way[t.at]!;
    const ring = city.fort.section(p.x, p.y)?.ring.id ?? 'outer';
    // Nobody lives any more where the demons are
    if ((city.hurt.rings?.[ring] ?? 0) > 0.5) return;
    const list = RINGS[ring] ?? RINGS.outer!;
    bag = bag.filter((k) => list.includes(k));
    if (!bag.length) bag = [...list].sort(() => rng.next() - 0.5);
    const a = w.join(bag.pop()!, '', 'folk', p.x, p.y, 60, new Stroller(t.way, t.at, rng.range(1, 1.8), [1.5, 5]));
    if (/boy|girl/.test(a.kind)) a.brain = new Stroller(t.way, t.at, rng.range(2.4, 3.2), [0.6, 2]);
    crowd.push(a);
  };
  let film = false;
  const start = w.lookAt ?? w.hero;
  for (let i = 0; i < most; i++) send(start, 3, 30);
  let quiet = 5;
  let turn = 0;
  s.meanwhile((function* (): Script {
    while (true) {
      const eye = w.lookAt ?? w.hero;
      for (const x of works) x.tick(eye);
      if (!film && ++turn % 5 === 0) {
        // Whoever is far behind goes home. Somebody else comes round the next corner.
        for (let i = crowd.length - 1; i >= 0; i--) {
          const a = crowd[i]!;
          if (Math.hypot(a.x - eye.x, a.y - eye.y) > 36 && !inSight(w, a)) {
            a.gone = true;
            crowd.splice(i, 1);
          }
        }
        if (crowd.length < most) send(eye, 20, 32);
      }
      if (!w.scene && (quiet -= TICK) < 0) {
        const near = crowd.filter((a) => !a.gone && !a.bark && Math.hypot(a.x - w.hero.x, a.y - w.hero.y) < 5.5);
        if (near.length) {
          rng.pick(near).say(rng.pick(words), 3);
          quiet = rng.range(7, 14);
        }
      }
      yield;
    }
  })());
  return {
    crowd: (on) => {
      film = on;
      if (on) for (let i = 0; i < most * 1.4; i++) send({ x: city.fort.cx, y: city.fort.cy + 70 }, 0, 60);
    },
  };
}
/** So that a guard's height is right from the first picture on. */
export const settle = (w: World): void => {
  for (const a of w.actors) if (!a.riding) a.z = w.map.rise(a.x, a.y, a.z);
};
