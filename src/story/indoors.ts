import { goods } from '../core/items';
import { tuning } from '../core/data';
import { inCast } from '../core/cast';
import { TICK } from '../core/loop';
import { t } from '../core/strings';
import type { World } from '../combat/world';
import type { Actor, Brain } from '../entities/actor';
import { Bystander } from '../entities/allies';
import { toward, turn, walk } from '../entities/brains';
import { houses, type Home } from '../world/home';
import type { Script, Story } from './story';

/** Somebody in a house: who, and how they are. */
export interface Inmate {
  who: string;
  /** Needs a moment before they trust anybody. */
  hides: boolean;
  /** Hurt, and slow. */
  hurt: boolean;
}
/** What the world knows of a house: who still waits in it, what is left in its chests, and what lurks there. */
export interface Household {
  inmates: Inmate[];
  foes: string[];
  /** How many of its stores are still full. */
  stores: number;
  /** Nobody has to be saved: they live here. */
  peace: boolean;
  /** What those who live here say. */
  words: readonly string[];
}
const R = houses.rescue;
const CHILDREN = /boy|girl|wean/;

/** Comes along: close behind the hero, but never in the way. */
export class Follower implements Brain {
  constructor(private readonly pace: number, private readonly step: string, private readonly gap: number) {}
  think(self: Actor, world: World): void {
    const h = world.hero;
    const d = Math.hypot(h.x - self.x, h.y - self.y);
    if (d > this.gap) {
      walk(self, world, h, Math.min(this.pace, 1.4 + d));
      self.play(this.step, this.step === 'limp' ? this.pace / 1.8 : this.pace / 3.1);
    } else {
      turn(self, toward(self, h), 6);
      self.play('idle', 1.2);
    }
  }
}

/** What happens in a house while the hero is in it. `saved` collects those who come along. */
export function indoors(home: Home, house: Household, saved: Inmate[], leave: () => void): (s: Story) => Script {
  return function* (s: Story): Script {
    const { world: w } = s;
    const h = w.hero;
    const spots = w.rng.shuffle([...home.spots]);
    const place = (who: string, i: number): { x: number; y: number } => {
      const p = spots[i % Math.max(1, spots.length)] ?? home.map.start;
      return { x: p.x + (i >= spots.length ? 0.6 : 0), y: p.y + (CHILDREN.test(who) ? 0.35 : 0) };
    };

    w.uses.push({ x: home.sill.x, y: home.sill.y - 0.1, r: 1.05, label: 'use.leave', act: leave });

    // ---- Fire along the walls
    for (const f of home.flames) w.hazards.push({ kind: 'patch', x: f.x, y: f.y, r: f.r, left: 9999, damage: R.fire.damage, next: 0.5, seed: f.x * 7 + f.y });

    // ---- Demons that have smelled somebody
    for (const [i, kind] of house.foes.entries()) {
      const p = spots[(i + 2) % spots.length] ?? home.map.start;
      const a = w.spawn(kind, p.x, p.y, { health: 0.7, damage: 0.7 });
      a.alert = true;
    }

    // ---- Chests and cupboards
    for (const [i, c] of home.stores.entries()) {
      if (i >= house.stores) break;
      const use = { x: c.x, y: c.y + 0.35, r: 1.15, label: 'use.search', act: (): void => {
        w.uses = w.uses.filter((u) => u !== use);
        house.stores--;
        open(w, c.x, c.y);
      } };
      w.uses.push(use);
    }

    // ---- People
    const party = [...house.inmates];
    for (const [i, m] of party.entries()) {
      if (!inCast(m.who)) continue;
      // A family hides together
      const p = place(m.who, 0);
      const at = { x: p.x + (i % 3) * 0.72 - 0.4, y: p.y + (i % 2) * 0.5 };
      w.map.collide(at, 0.3);
      const b = new Bystander(at, w.rng.range(0, Math.PI * 2));
      b.afraid = !house.peace;
      const a = w.join(m.who, '', 'folk', at.x, at.y, 40, b);
      a.angle = Math.PI / 2;
      if (house.peace) {
        const use = { x: a.x, y: a.y, r: 1.5, label: 'use.greet', on: a, act: (): void => a.say(w.rng.pick(house.words), 3) };
        w.uses.push(use);
        continue;
      }
      if (i === 0) s.meanwhile(frightened(s, a, party, house, saved));
      else a.brain = new Bystander(at, 0.5);
      if (m.hides) a.play('duck');
      list.set(a, m);
      s.who.set(`inmate${i}`, a);
    }

    while (true) {
      // Whoever stands in the fire notices it at once
      if (w.hero.alive && w.time > 0.4 && home.flames.some((f) => Math.hypot(f.x - h.x, f.y - h.y) < f.r + 0.1) && w.rng.chance(0.02)) w.emit({ type: 'note', key: 'note.burning' });
      yield;
    }
  };
}
/** Who is who in the house the hero is in. */
const list = new Map<Actor, Inmate>();

/** They call out, they wait, and when somebody has talked to them for a moment, all of them get up and come along. */
function* frightened(s: Story, first: Actor, party: readonly Inmate[], house: Household, saved: Inmate[]): Script {
  const { world: w } = s;
  const h = w.hero;
  yield;
  const all = party.map((_, i) => s.who.get(`inmate${i}`)).filter((a): a is Actor => !!a);
  let trusted = false;
  const hides = party.some((m) => m.hides);
  const use = { x: first.x, y: first.y, r: 1.7, label: hides ? 'use.comfort' : 'use.takeAlong', on: first, ...(hides ? { hold: R.trust } : {}), act: (): void => {
    if (w.foes().some((a) => a.alive)) return void w.emit({ type: 'note', key: 'note.demonsFirst' });
    trusted = true;
  } };
  w.uses.push(use);
  let cry = 0.6;
  while (!trusted) {
    if ((cry -= TICK) < 0) {
      cry = w.rng.range(3.4, 5.4);
      first.say(t(`indoors.${hides ? 'hides' : party[0]!.hurt ? 'hurt' : 'calls'}.${w.rng.int(1, 3)}`), 2.4);
    }
    yield;
  }
  w.uses = w.uses.filter((u) => u !== use);
  h.angle = Math.atan2(first.y - h.y, first.x - h.x);
  first.say(t(`indoors.thanks.${w.rng.int(1, 4)}`), 2.6);
  for (const [i, a] of all.entries()) {
    const m = list.get(a) ?? party[i]!;
    const child = CHILDREN.test(m.who);
    a.brain = new Follower(m.hurt ? 2.1 : child ? 4.4 : 3.9, m.hurt && !child ? 'limp' : 'walk', 1.1 + i * 0.55);
    saved.push(m);
  }
  house.inmates = [];
  s.screen.news(t(saved.length === 1 ? 'indoors.found.one' : 'indoors.found', { n: saved.length }), t('indoors.found.line'));
}

/** What a chest holds: a few coins, something to eat, and now and then a potion. */
function open(w: World, x: number, y: number): void {
  const L = houses.loot;
  const at = { x, y: y + 0.5, z: 0.7, px: x, py: y + 0.5, pz: 0.7, age: 0 };
  const toss = (): { vx: number; vy: number; vz: number } => ({ vx: w.rng.range(-1.1, 1.1), vy: w.rng.range(0.6, 1.5), vz: w.rng.range(2.6, 3.8) });
  w.emit({ type: 'dust', x, y });
  if (w.rng.chance(L.empty)) return w.emit({ type: 'words', text: t('indoors.empty'), x, y, tone: 'white' });
  const coins = w.rng.int(L.coins[0]!, L.coins[1]!);
  for (let left = coins; left > 0; left -= 4) w.drops.push({ kind: 'coin', gear: null, n: Math.min(4, left), ...at, ...toss() });
  if (w.rng.chance(L.potion * tuning.difficulty.normal.potions)) w.drops.push({ kind: 'potion', gear: null, ...at, ...toss() });
  for (const [id, chance] of Object.entries(L.goods)) if (goods.has(id) && w.rng.chance(chance)) {
    w.drops.push({ kind: 'good', gear: null, good: id, n: 1, ...at, ...toss() });
    break;
  }
}
