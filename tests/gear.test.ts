import { describe, expect, it } from 'vitest';
import openJson from '../data/open.json';
import { plainCharacter } from '../src/core/character';
import { abilities, classes, gear, tuning, type GearSlot, type Rarity } from '../src/core/data';
import { armoury, gearKey } from '../src/core/items';
import { weapon, worth } from '../src/combat/stats';
import { Hero } from '../src/entities/hero';
import { World } from '../src/combat/world';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import { SKILLS, think } from './bot';

// The balance of the open world. Every class fights the people, the animals and the demons of every kind of country, in every kind of
// gear. The whole table: GEARTABLE=1 npx vitest run tests/gear.test.ts (JOBS=fighter,rogue for some classes only)
declare const process: { env: Record<string, string | undefined> };

const R = tuning.regions;
type Region = keyof typeof R.list;
type Gear = 'campaign' | Rarity;
const GEARS: Gear[] = ['campaign', 'common', 'fine', 'masterwork', 'legendary'];
const REGIONS = Object.keys(R.list) as Region[];
const JOBS = [...classes.keys()];

/** A whole outfit of one kind, as a smith of that country would sell it. */
export function dress(h: Hero, kind: Gear, level: number, seed: number): number {
  let price = 0;
  const put = (id: string, slot: GearSlot): void => {
    if (!gear.get(id)) return;
    h.pack.store(id, true);
    h.wear(id, slot);
    price += gear.get(id)!.value;
  };
  if (kind === 'campaign') {
    // What the people of the story leave a hero with
    const f = h.weapon.family as string;
    put(f === 'bow' ? 'highland_leathers' : f === 'staff' ? 'highland_robe' : 'highland_warmail', 'chest');
    put('highland_warcloak', 'cloak');
    return price;
  }
  const slots: GearSlot[] = ['weapon', 'offhand', 'head', 'chest', 'hands', 'legs', 'boots', 'cloak', 'ring', 'ring2', 'trinket'];
  const own = h.own.id;
  for (const [i, slot] of slots.entries()) {
    const want = slot === 'ring2' ? 'ring' : slot;
    const list = [...armoury.values()].filter((b) => b.slot === want && b.from <= level && (want !== 'weapon' || b.weapon === own)).map((b) => gearKey(b.id, kind, level, seed * 37 + i * 101)).filter((id) => h.canWear(gear.get(id)!));
    // Whoever holds a weapon with both hands has none left for a shield
    const can = slot === 'offhand' && h.worn.weapon && gear.get(h.worn.weapon)!.hands === 2 ? list.filter((id) => gear.get(id)!.sub !== 'shield') : list;
    if (can.length) put(can.sort((a, b) => worth(gear.get(a)!) - worth(gear.get(b)!)).at(-1)!, slot);
  }
  return price;
}
/** The talents a player would have by then: down one branch, then the next. */
function learn(h: Hero): void {
  h.talents.extra = 9;
  for (const b of h.talents.tree) for (let n = 0; n < 4; n++) for (const x of b.talents) if (h.talents.left > 0) h.talents.learn(x.id);
  h.rescore();
}

export interface Fight {
  won: boolean;
  time: number;
  /** Damage taken, as a share of all health. */
  taken: number;
  potions: number;
}
/** One hero against one band, or against one rift with all its waves. */
export function fight(job: string, kind: Gear, region: Region, band: number, seed: number): Fight {
  const r = R.list[region];
  const map = new GameMap(mapData('proving_ground'));
  const who = plainCharacter(job);
  if (job === 'sorcerer') who.path = Object.keys(abilities.bloodlines)[seed % 5]!;
  const h = new Hero(who).put(23, 22);
  h.setLevel(r.level);
  dress(h, kind, Math.max(1, r.level - 1), seed);
  learn(h);
  h.gift = 'same_land';
  h.refill();
  h.potions = R.potions;
  // Every second time the last fight was only a moment ago, and the great abilities are still resting
  if (seed % 2 === 0) h.powers.cool[0] = h.powers.cool[1] = h.powers.cool[2] = 40;
  const w = new World(map, seed * 7 + band, h);
  const waves = ('rift' in r ? openJson.rift.waves : [r.bands[band]!]) as unknown as Record<string, number>[];
  let taken = 0;
  let next = 0;
  let rest = 0;
  while (h.alive && w.time < R.limit) {
    if (!w.foes().length && (rest -= 1 / 60) <= 0) {
      const now = waves[next++];
      if (!now) break;
      rest = 2.2;
      let i = 0;
      const n = Object.values(now).reduce((a, b) => a + b, 0);
      for (const [id, many] of Object.entries(now)) for (let k = 0; k < many; k++) {
        const a = (i++ / n) * 6.283;
        const more = id === 'bandit_captain' || id === 'wolf_alpha' ? 1 : 0;
        const level = 'rift' in r ? r.level + openJson.rift.over : r.level + more;
        w.spawn(id, 23 + Math.cos(a) * 3, 10 + Math.sin(a) * 2, { level, ...('rift' in r ? { health: openJson.rift.strong, lead: openJson.rift.lead, rush: openJson.rift.rush } : {}) }).alert = true;
      }
    }
    const near = w.foes().sort((a, b) => a.gap(h.x, h.y) - b.gap(h.x, h.y))[0];
    w.tick(think(w, SKILLS[seed % 4 < 2 ? 'new' : 'normal']!, near ?? { x: 23, y: 16 }), false);
    for (const e of w.events) if (e.type === 'hit' && e.target === h) taken += e.amount;
    w.events.length = 0;
  }
  return { won: h.alive && w.time < R.limit, time: w.time, taken: taken / h.maxHp, potions: R.potions - h.potions };
}
export interface Cell {
  won: number;
  time: number;
  taken: number;
  potions: number;
}
export function cell(job: string, kind: Gear, region: Region, seeds: number): Cell {
  const r = R.list[region];
  const all: Fight[] = [];
  for (let band = 0; band < ('rift' in r ? 1 : r.bands.length); band++) for (let s = 1; s <= seeds; s++) all.push(fight(job, kind, region, band, s));
  const mean = (f: (q: Fight) => number): number => all.reduce((n, q) => n + f(q), 0) / all.length;
  return { won: mean((q) => (q.won ? 1 : 0)), time: mean((q) => q.time), taken: mean((q) => q.taken), potions: mean((q) => q.potions) };
}
/** What is wrong with a fight, or nothing: gear of the country should make it fair, weak gear should make it a risk. */
export function verdict(job: string, kind: Gear, region: Region, c: Cell): '' | 'easy' | 'hard' {
  const [least, blood] = R.fair[kind] as [number, number];
  const { risk } = R.list[region];
  // Demons are meant to be too much for most: whoever wins two of three there has done well
  if (c.won < least * (risk > 1.5 ? 0.6 : 1)) return 'hard';
  if (c.won >= 1 && c.taken < blood * risk * (weapon(classes.get(job)!.weapon).kind === 'melee' ? 1 : R.far)) return 'easy';
  return '';
}

it.runIf(process.env.GEARTABLE)('gear table', { timeout: 600000 }, () => {
  const seeds = Number(process.env.SEEDS ?? 4);
  for (const job of (process.env.JOBS ?? JOBS.join()).split(',')) for (const region of (process.env.REGIONS?.split(',') ?? REGIONS) as Region[]) {
    const cells = GEARS.map((kind) => {
      const c = cell(job, kind, region, seeds);
      const v = verdict(job, kind, region, c);
      return `${`${Math.round(c.won * 100)}%`.padStart(4)} ${String(Math.round(c.time)).padStart(3)}s ${`${Math.round(c.taken * 100)}%`.padStart(4)}${v === 'easy' ? ' <' : v === 'hard' ? ' >' : '  '}`;
    });
    console.log(`GEAR ${job.padEnd(10)}| ${region.padEnd(7)}| ${cells.join(' | ')}`);
  }
});

describe('the gear of the open world', () => {
  it('costs more the stronger it is, tier by tier and level by level', () => {
    for (const base of armoury.keys()) {
      let before = 0;
      for (const kind of ['common', 'fine', 'masterwork', 'legendary'] as const) {
        const g = gear.get(gearKey(base, kind, 12, 5))!;
        expect(g.value, g.id).toBeGreaterThan(before);
        expect(g.value, g.id).toBeGreaterThan(gear.get(gearKey(base, kind, 6, 5))!.value);
        before = g.value;
      }
    }
  });
  it('makes strong country a risk in weak gear, and a fair fight in good gear', { timeout: 60000 }, () => {
    for (const job of ['fighter', 'ranger', 'wizard']) for (const region of ['valley', 'glen'] as const) {
      const [weak, good] = [cell(job, 'campaign', region, 2), cell(job, 'legendary', region, 2)];
      expect(weak.taken, `${job} ${region}`).toBeGreaterThan(good.taken * 2);
      expect(good.won, `${job} ${region}`).toBeGreaterThan(0.8);
      expect(good.time, `${job} ${region}`).toBeLessThan(weak.time * 1.05 + 4);
    }
  });
  it('gives nobody an easy country, and nobody an impossible one', { timeout: 60000 }, () => {
    const odd: string[] = [];
    for (const [i, job] of JOBS.entries()) {
      const region = (['valley', 'pass', 'glen'] as const)[i % 3]!;
      const v = verdict(job, 'fine', region, cell(job, 'fine', region, 4));
      if (v) odd.push(`${job} in ${region}: ${v}`);
    }
    expect(odd).toEqual([]);
  });
});
